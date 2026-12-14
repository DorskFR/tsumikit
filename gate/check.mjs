import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync } from 'node:fs';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderSite } from './render.mjs';

export const MIN_CSSDIFF = '0.14.0';
const HERE = dirname(fileURLToPath(import.meta.url));
const LINT_CLI = join(HERE, '..', 'lint', 'cli.mjs');


/**
 * @typedef {{
 *   manifest: string,
 *   root?: string,
 *   out?: string,
 *   themes?: string[],
 *   widths?: string,
 *   timeout?: number,
 *   lint?: false | { paths?: string[], disable?: string[] },
 *   cssdiff?: {
 *     config?: string,
 *     baseline?: { phone?: string, desktop?: string, tokens?: string },
 *     requireContrastCoverage?: number,
 *     stress?: string[],
 *     failOn?: string[],
 *     fontDirs?: string[],
 *     scale?: string | false,
 *     tokens?: boolean,
 *   },
 * }} CheckConfig
 * @typedef {{ stage: string, rule: string, severity: string, message: string, file?: string, line?: number, page?: string, entry?: string, theme?: string, viewport?: string, element?: string, widths?: string }} Finding
 * @typedef {{ stage: string, status: 'pass' | 'fail' | 'error' | 'blocked' | 'skipped', summary: string, findings: Finding[], ms: number, coverage?: unknown }} StageResult
 */

/** @param {string} file */
export async function loadCheckConfig(file) {
	const path = resolve(file);
	if (!existsSync(path)) throw new Error(`no config at ${file}`);
	const config = /** @type {CheckConfig} */ ((await import(pathToFileURL(path).href)).default);
	if (!config || typeof config.manifest !== 'string') throw new Error(`${file} needs a default export with "manifest"`);
	return { config, dir: dirname(path) };
}

/** @param {string} a @param {string} b */
export function versionAtLeast(a, b) {
	const pa = a.split('.').map(Number);
	const pb = b.split('.').map(Number);
	for (let i = 0; i < 3; i++) {
		if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
	}
	return true;
}

function installHint() {
	const asset =
		process.platform === 'darwin'
			? 'cssdiff-darwin-arm64'
			: process.arch === 'arm64'
				? 'cssdiff-aarch64-linux-gnu'
				: 'cssdiff-x86_64-linux-gnu';
	return [
		'Install it:',
		`  curl -fsSL -o ~/.local/bin/cssdiff https://github.com/DorskFR/cssdiff/releases/latest/download/${asset}`,
		'  chmod +x ~/.local/bin/cssdiff',
		'or point CSSDIFF_BIN at the binary.'
	].join('\n');
}

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ cwd?: string, timeout?: number, env?: NodeJS.ProcessEnv }} [opts]
 * @returns {Promise<{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }>}
 */
function run(cmd, args, opts = {}) {
	return new Promise((done) => {
		let stdout = '';
		let stderr = '';
		let timedOut = false;
		const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'] });
		const timer = opts.timeout
			? setTimeout(() => {
					timedOut = true;
					child.kill('SIGKILL');
				}, opts.timeout)
			: null;
		child.stdout.on('data', (d) => (stdout += d));
		child.stderr.on('data', (d) => (stderr += d));
		child.on('error', (e) => {
			if (timer) clearTimeout(timer);
			done({ code: null, stdout, stderr, timedOut, spawnError: e });
		});
		child.on('close', (code) => {
			if (timer) clearTimeout(timer);
			done({ code, stdout, stderr, timedOut });
		});
	});
}

/** @param {NodeJS.ProcessEnv} env */
function whichCssdiff(env) {
	if (env.CSSDIFF_BIN) return { path: env.CSSDIFF_BIN, from: 'CSSDIFF_BIN' };
	for (const dir of (env.PATH ?? '').split(delimiter)) {
		if (!dir) continue;
		const candidate = join(dir, 'cssdiff');
		try {
			accessSync(candidate, constants.X_OK);
			return { path: candidate, from: 'PATH' };
		} catch {}
	}
	return null;
}

/**
 * @param {NodeJS.ProcessEnv} env
 * @returns {Promise<{ ok: true, path: string, version: string } | { ok: false, message: string }>}
 */
export async function findCssdiff(env = process.env) {
	const found = whichCssdiff(env);
	if (!found) return { ok: false, message: `cssdiff ${MIN_CSSDIFF} or newer is required and was not found on PATH.\n${installHint()}` };
	if (!existsSync(found.path)) return { ok: false, message: `${found.from} points at ${found.path}, which does not exist.\n${installHint()}` };
	const r = await run(found.path, ['--version'], { timeout: 15_000, env });
	const m = /cssdiff\s+(\d+\.\d+\.\d+)/.exec(r.stdout);
	if (r.code !== 0 || !m) {
		return { ok: false, message: `${found.path} --version did not report a cssdiff version (${(r.spawnError?.message ?? r.stderr.trim()) || `exit ${r.code}`}).\n${installHint()}` };
	}
	if (!versionAtLeast(m[1], MIN_CSSDIFF)) {
		return { ok: false, message: `cssdiff ${m[1]} at ${found.path} is older than the required ${MIN_CSSDIFF}.\n${installHint()}` };
	}
	return { ok: true, path: found.path, version: m[1] };
}

/** @param {string} page */
function pageParts(page) {
	const m = /(?:^|\/)(?:(phone|desktop)\/)?([^/]+)\.([^./]+)\.html$/.exec(page);
	return m ? { viewport: m[1], entry: m[2], theme: m[3] } : {};
}

/** @param {[number, number][] | undefined} widths */
function formatWidths(widths) {
	if (!Array.isArray(widths)) return undefined;
	return widths.map(([a, b]) => (a === b ? `${a}px` : `${a}–${b}px`)).join(', ');
}

/**
 * @param {string} stage
 * @param {string} viewport
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} expectedPages
 * @param {number} timeout
 * @returns {Omit<StageResult, 'ms'>}
 */
export function readLayout(stage, viewport, r, expectedPages, timeout) {
	const tail = r.stderr.trim().split('\n').slice(-3).join(' / ');
	if (r.timedOut) return { stage, status: 'error', summary: `cssdiff timed out after ${timeout / 1000}s`, findings: [] };
	if (r.spawnError) return { stage, status: 'error', summary: `cssdiff did not start: ${r.spawnError.message}`, findings: [] };
	let json;
	try {
		json = JSON.parse(r.stdout);
	} catch {
		return { stage, status: 'error', summary: `cssdiff produced no result (exit ${r.code}): ${tail}`, findings: [] };
	}
	const errors = /** @type {unknown[]} */ (json.errors ?? []);
	const pages = /** @type {{ page: string, findings: any[], coverage?: unknown }[]} */ (json.pages ?? []);
	/** @type {Finding[]} */
	const findings = [];
	for (const p of pages) {
		const page = `${viewport}/${p.page}`;
		const parts = pageParts(page);
		for (const f of p.findings ?? []) {
			findings.push({
				stage,
				rule: f.rule,
				severity: f.severity,
				message: f.subject ?? '',
				page,
				entry: parts.entry,
				theme: parts.theme,
				viewport: f.condition ? `${viewport} ${f.condition}` : viewport,
				element: f.element,
				widths: formatWidths(f.widths)
			});
		}
	}
	const coverage = pages.some((p) => p.coverage !== undefined)
		? Object.fromEntries(pages.map((p) => [`${viewport}/${p.page}`, p.coverage]))
		: undefined;
	if (r.code === 2 || errors.length) {
		return { stage, status: 'error', summary: `cssdiff failed: ${errors.length ? JSON.stringify(errors[0]) : tail}`, findings, coverage };
	}
	if (pages.length !== expectedPages) {
		return { stage, status: 'error', summary: `cssdiff checked ${pages.length} of ${expectedPages} pages`, findings, coverage };
	}
	const blocking = findings.filter((f) => f.severity === 'error');
	const warnings = findings.filter((f) => f.severity === 'warning').length;
	if (r.code === 1) {
		return {
			stage,
			status: 'fail',
			summary: `${blocking.length} error${blocking.length === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'} on ${pages.length} pages`,
			findings,
			coverage
		};
	}
	if (r.code !== 0) return { stage, status: 'error', summary: `cssdiff exited ${r.code}: ${tail}`, findings, coverage };
	return { stage, status: 'pass', summary: `${pages.length} pages, ${warnings} warning${warnings === 1 ? '' : 's'}`, findings, coverage };
}

/**
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} expectedPages
 * @param {number} timeout
 * @returns {Omit<StageResult, 'ms'>}
 */
export function readTokens(r, expectedPages, timeout) {
	const stage = 'tokens';
	const tail = r.stderr.trim().split('\n').slice(-3).join(' / ');
	if (r.timedOut) return { stage, status: 'error', summary: `cssdiff timed out after ${timeout / 1000}s`, findings: [] };
	if (r.spawnError) return { stage, status: 'error', summary: `cssdiff did not start: ${r.spawnError.message}`, findings: [] };
	let json;
	try {
		json = JSON.parse(r.stdout);
	} catch {
		return { stage, status: 'error', summary: `cssdiff produced no result (exit ${r.code}): ${tail}`, findings: [] };
	}
	/** @type {Finding[]} */
	const findings = (json.findings ?? []).map((/** @type {any} */ f) => ({
		stage,
		rule: `${f.category}:${f.kind}`,
		severity: f.severity ?? (f.kind === 'off-scale' ? 'error' : 'warning'),
		message: `${f.value} (${f.elements} element${f.elements === 1 ? '' : 's'})`,
		page: f.page,
		...pageParts(f.page ?? ''),
		element: f.element
	}));
	const pages = typeof json.pages === 'number' ? json.pages : (json.pages ?? []).length;
	if (r.code === 2 || (json.errors ?? []).length) {
		return { stage, status: 'error', summary: `cssdiff failed: ${(json.errors ?? []).length ? JSON.stringify(json.errors[0]) : tail}`, findings };
	}
	if (pages !== expectedPages) return { stage, status: 'error', summary: `cssdiff checked ${pages} of ${expectedPages} pages`, findings };
	const off = findings.filter((f) => f.severity === 'error').length;
	if (r.code === 1) return { stage, status: 'fail', summary: `${off} value${off === 1 ? '' : 's'} off the scale on ${pages} pages`, findings };
	if (r.code !== 0) return { stage, status: 'error', summary: `cssdiff exited ${r.code}: ${tail}`, findings };
	return { stage, status: 'pass', summary: `${pages} pages, ${findings.length} near-duplicate${findings.length === 1 ? '' : 's'}`, findings };
}

/**
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} timeout
 * @param {string} cwd
 * @returns {Omit<StageResult, 'ms'>}
 */
function readLint(r, timeout, cwd) {
	const stage = 'lint';
	if (r.timedOut) return { stage, status: 'error', summary: `tsumikit-lint timed out after ${timeout / 1000}s`, findings: [] };
	if (r.spawnError) return { stage, status: 'error', summary: `tsumikit-lint did not start: ${r.spawnError.message}`, findings: [] };
	let json;
	try {
		json = JSON.parse(r.stdout);
	} catch {
		return { stage, status: 'error', summary: `tsumikit-lint failed (exit ${r.code}): ${r.stderr.trim().split('\n')[0]}`, findings: [] };
	}
	/** @type {Finding[]} */
	const findings = (json.findings ?? []).map((/** @type {any} */ f) => ({
		stage,
		rule: f.rule,
		severity: 'error',
		message: f.message,
		file: relative(process.cwd(), resolve(cwd, f.file)),
		line: f.line
	}));
	if (r.code === 0 && findings.length === 0) return { stage, status: 'pass', summary: `no problems in ${json.files} files`, findings };
	if (r.code === 1) return { stage, status: 'fail', summary: `${findings.length} problem${findings.length === 1 ? '' : 's'} in ${json.files} files`, findings };
	return { stage, status: 'error', summary: `tsumikit-lint exited ${r.code}`, findings };
}

/**
 * @param {CheckConfig} config
 * @param {{ dir: string, env?: NodeJS.ProcessEnv, onStage?: (result: StageResult) => void }} options
 */
export async function runCheck(config, options) {
	const { dir } = options;
	const env = options.env ?? process.env;
	const at = (/** @type {string} */ p) => resolve(dir, p);
	const timeout = (config.timeout ?? 300) * 1000;
	const out = at(config.out ?? '.tsumikit/render');
	const widths = config.widths ?? '320..1440:8';
	const cd = config.cssdiff ?? {};
	/** @type {StageResult[]} */
	const results = [];
	/** @param {Omit<StageResult, 'ms'>} r @param {number} start */
	const emit = (r, start) => {
		const full = { ...r, ms: Math.round(performance.now() - start) };
		results.push(full);
		options.onStage?.(full);
		return full;
	};

	const lintStage = (async () => {
		const start = performance.now();
		if (config.lint === false) return emit({ stage: 'lint', status: 'skipped', summary: 'disabled in the config', findings: [] }, start);
		const paths = config.lint?.paths ?? ['src'];
		const args = [LINT_CLI, '--json', ...(config.lint?.disable?.length ? ['--disable', config.lint.disable.join(',')] : []), ...paths];
		const r = await run(process.execPath, args, { cwd: dir, timeout, env });
		return emit(readLint(r, timeout, dir), start);
	})();

	const toolStage = (async () => {
		const start = performance.now();
		const found = await findCssdiff(env);
		emit(
			found.ok
				? { stage: 'cssdiff', status: 'pass', summary: `${found.version} at ${found.path}`, findings: [] }
				: { stage: 'cssdiff', status: 'error', summary: found.message, findings: [] },
			start
		);
		return found;
	})();

	const renderStage = (async () => {
		const start = performance.now();
		/** @type {ReturnType<typeof setTimeout> | undefined} */
		let timer;
		try {
			const report = await Promise.race([
				renderSite({ manifest: at(config.manifest), root: config.root ? at(config.root) : undefined, out, themes: config.themes }),
				new Promise((_, reject) => {
					timer = setTimeout(() => reject(new Error(`timed out after ${timeout / 1000}s`)), timeout);
				})
			]);
			const r = /** @type {import('./render.mjs').RenderReport} */ (report);
			const pages = r.pages.phone.length + r.pages.desktop.length;
			/** @type {Finding[]} */
			const findings = r.errors.map((e) => ({ stage: 'render', rule: 'render', severity: 'error', entry: e.entry, message: e.message }));
			const counts = `${r.rendered} rendered, ${r.cached} unchanged${r.skipped ? `, ${r.skipped} skipped` : ''}; ${pages} pages`;
			emit(
				r.errors.length
					? { stage: 'render', status: 'fail', summary: `${r.errors.length} error${r.errors.length === 1 ? '' : 's'}; ${counts}`, findings }
					: { stage: 'render', status: 'pass', summary: counts, findings },
				start
			);
			return r;
		} catch (e) {
			emit({ stage: 'render', status: 'error', summary: /** @type {Error} */ (e).message.split('\n')[0], findings: [] }, start);
			return null;
		} finally {
			clearTimeout(timer);
		}
	})();

	const [tool, report] = await Promise.all([toolStage, renderStage]);
	/** @param {string} stage @param {string} why */
	const blocked = (stage, why) => emit({ stage, status: 'blocked', summary: why, findings: [] }, performance.now());
	const common = [
		...(cd.config ? ['--config', at(cd.config)] : []),
		...(cd.requireContrastCoverage !== undefined ? ['--require-contrast-coverage', String(cd.requireContrastCoverage)] : []),
		...(cd.stress?.length ? ['--stress', cd.stress.join(',')] : []),
		...(cd.failOn?.length ? ['--fail-on', cd.failOn.join(',')] : []),
		...(cd.fontDirs ?? []).flatMap((d) => ['--font-dir', at(d)])
	];
	/** @type {Promise<unknown>[]} */
	const cssdiffStages = [];
	const why = !tool.ok ? 'cssdiff is unavailable' : !report ? 'the render did not finish' : null;
	for (const vp of /** @type {const} */ (['phone', 'desktop'])) {
		const stage = `layout:${vp}`;
		if (why) {
			blocked(stage, why);
			continue;
		}
		const pages = /** @type {import('./render.mjs').RenderReport} */ (report).pages[vp].length;
		if (pages === 0) {
			if (/** @type {import('./render.mjs').RenderReport} */ (report).errors.length) blocked(stage, `no ${vp} page rendered`);
			else emit({ stage, status: 'skipped', summary: `no ${vp} entries in the manifest`, findings: [] }, performance.now());
			continue;
		}
		const baseline = cd.baseline?.[vp];
		const args = [
			'layout',
			'--json',
			...(vp === 'phone' ? ['--device', 'mobile'] : ['--widths', widths]),
			...common,
			...(baseline ? ['--baseline', at(baseline)] : []),
			join(out, vp)
		];
		const start = performance.now();
		cssdiffStages.push(
			run(/** @type {{ path: string }} */ (tool).path, args, { cwd: dir, timeout, env }).then((r) => emit(readLayout(stage, vp, r, pages, timeout), start))
		);
	}
	if (cd.tokens === false) emit({ stage: 'tokens', status: 'skipped', summary: 'disabled in the config', findings: [] }, performance.now());
	else if (why) blocked('tokens', why);
	else if (/** @type {import('./render.mjs').RenderReport} */ (report).pages.phone.length + /** @type {import('./render.mjs').RenderReport} */ (report).pages.desktop.length === 0) {
		blocked('tokens', 'no page rendered');
	} else {
		const r = /** @type {import('./render.mjs').RenderReport} */ (report);
		const pages = r.pages.phone.length + r.pages.desktop.length;
		const scale = cd.scale === undefined ? 'site' : cd.scale;
		const args = [
			'tokens',
			'--json',
			...(scale ? ['--scale', scale === 'site' ? 'site' : at(scale)] : []),
			...(cd.baseline?.tokens ? ['--baseline', at(cd.baseline.tokens)] : []),
			out
		];
		const start = performance.now();
		cssdiffStages.push(
			run(/** @type {{ path: string }} */ (tool).path, args, { cwd: dir, timeout, env }).then((r2) => emit(readTokens(r2, pages, timeout), start))
		);
	}
	await Promise.all([lintStage, ...cssdiffStages]);
	const order = ['lint', 'cssdiff', 'render', 'layout:phone', 'layout:desktop', 'tokens'];
	results.sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage));
	const ok = results.every((r) => r.status === 'pass' || r.status === 'skipped');
	return {
		ok,
		config: {
			manifest: config.manifest,
			out: relative(dir, out) || '.',
			themes: config.themes ?? null,
			widths,
			lint: config.lint === false ? false : { paths: config.lint?.paths ?? ['src'], disable: config.lint?.disable ?? [] },
			cssdiff: { ...cd, min: MIN_CSSDIFF }
		},
		stages: results
	};
}

const SHOWN = 12;

/** @param {StageResult} r */
export function formatStage(r) {
	const mark = { pass: 'ok', fail: 'FAIL', error: 'ERROR', blocked: 'BLOCKED', skipped: 'skip' }[r.status];
	const head = `${mark.padEnd(7)} ${r.stage.padEnd(14)} ${r.summary.split('\n')[0]}  (${(r.ms / 1000).toFixed(1)}s)`;
	const lines = [head, ...r.summary.split('\n').slice(1).map((l) => `        ${l}`)];
	const shown = r.findings.filter((f) => f.severity === 'error');
	for (const f of shown.slice(0, SHOWN)) {
		const where = f.file
			? `${f.file}:${f.line}`
			: f.page
				? `${f.page}${f.element ? ` ${f.element}` : ''}`
				: (f.entry ?? '');
		const extra = [f.viewport && f.page && !f.page.startsWith(`${f.viewport}/`) ? f.viewport : '', f.widths ?? ''].filter(Boolean).join(' ');
		lines.push(`        ${f.rule.padEnd(16)} ${where}  ${f.message}${extra ? `  ${extra}` : ''}`);
	}
	if (shown.length > SHOWN) lines.push(`        … ${shown.length - SHOWN} more (--json lists all)`);
	return lines.join('\n');
}
