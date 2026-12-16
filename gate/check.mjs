import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMPOSITION_RULES } from '../lint/context.mjs';
import { collectFiles } from '../lint/index.mjs';
import { BREAKPOINTS } from '../lint/breakpoints.mjs';
import { aggregate, BASELINE_VERSION, compare, fingerprint, judge, matcher, parseWidths, readBaseline, writeBaseline } from './baseline.mjs';
import { elements, parse } from './html.mjs';
import { createPool, defaultParallelism, hashFile, layout as layoutRun, run, stable, tokensPlan, tokens as tokensRun, writeOwn } from './cssdiff.mjs';
import { allowData, DATA_ATTRIBUTE } from './data-allowance.mjs';
import { lockOut } from './lock.mjs';
import { MODAL_ATTRIBUTE, renderSite } from './render.mjs';

export const MIN_CSSDIFF = '0.24.0';
const HERE = dirname(fileURLToPath(import.meta.url));
const LINT_CLI = join(HERE, '..', 'lint', 'cli.mjs');
export const DEFAULT_CONSTRAINTS = join(HERE, 'constraints.default.json');
const CONSTRAINT_KINDS = ['action-rows', 'repeated-actions', 'insets', 'single-line', 'unique-text', 'contrast-exceptions'];
const SHOWCASE = '[data-floor-showcase]';
const BASELINED = new Set(['lint', 'layout:phone', 'layout:desktop', 'tokens']);

/**
 * @typedef {{
 *   manifest: string,
 *   root?: string,
 *   out?: string,
 *   themes?: string[],
 *   widths?: string,
 *   timeout?: number,
 *   baseline?: string,
 *   lint?: false | { paths?: string[], rules?: string[], disable?: string[], config?: string },
 *   cssdiff?: {
 *     config?: string,
 *     defaults?: boolean,
 *     allowShowcase?: boolean,
 *     requireContrastCoverage?: number,
 *     maxSkippedShare?: number,
 *     stress?: string[],
 *     failOn?: string[],
 *     fontDirs?: string[],
 *     scale?: string | false,
 *     tokens?: boolean,
 *     jobs?: number | null,
 *     shards?: number,
 *     parallel?: number,
 *   },
 * }} CheckConfig
 * @typedef {{
 *   stage: string, rule: string, severity: string, message: string, file?: string, line?: number, page?: string, entry?: string,
 *   theme?: string, viewport?: string, element?: string, path?: string, widths?: string, condition?: string, role?: string,
 *   selector?: string, measured?: number, allowed?: number, margin?: number, measure?: number, value?: string,
 *   anchor?: string, fingerprint?: string,
 *   baseline?: 'new' | 'worse' | 'known'
 * }} Finding
 * @typedef {{ stage: string, status: 'pass' | 'fail' | 'error' | 'blocked' | 'skipped', summary: string, findings: Finding[], ms: number, coverage?: unknown, rules?: string[], exempt?: string[], skipped?: Record<string, number> }} StageResult
 * @typedef {{ maxShare: number, blocks: (page: string) => number, modals?: (page: string) => string[] }} SkipGuard
 */

/** @param {string | Buffer} data */
const sha = (data) => createHash('sha256').update(data).digest('hex');

/** @param {string} file */
export async function loadCheckConfig(file) {
	const path = resolve(file);
	if (!existsSync(path)) throw new Error(`no config at ${file}`);
	const config = /** @type {CheckConfig} */ ((await import(pathToFileURL(path).href)).default);
	if (!config || typeof config.manifest !== 'string') throw new Error(`${file} needs a default export with "manifest"`);
	if (/** @type {any} */ (config.cssdiff)?.baseline) {
		throw new Error(`${file}: "cssdiff.baseline" is replaced by one top-level "baseline" file that tsumikit-check keeps for every stage`);
	}
	try {
		resolveWidths(config.widths);
	} catch (e) {
		throw new Error(`${file}: ${/** @type {Error} */ (e).message}`);
	}
	return { config, dir: dirname(path), file: path };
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

export const FULL_SWEEP = '320..1440:8';
const COMMON_WIDTHS = [320, 390, 768, 1280, 1440];

/** Every kit breakpoint and the pixel on each side of it, with the common phone, tablet and desktop widths. */
export function breakpointWidths() {
	const all = new Set(COMMON_WIDTHS);
	for (const bp of BREAKPOINTS) for (const w of [bp.px - 1, bp.px, bp.px + 1]) all.add(w);
	return [...all].sort((a, b) => a - b).join(',');
}

/**
 * The desktop widths a run checks: "breakpoints" (the default), "full" (every 8px from 320 to 1440) or a cssdiff
 * width list / range.
 * @param {string | undefined} spec
 * @param {boolean} fullSweep
 * @returns {{ policy: string, widths: string }}
 */
export function resolveWidths(spec, fullSweep = false) {
	if (fullSweep || spec === 'full') return { policy: 'full', widths: FULL_SWEEP };
	if (spec === undefined || spec === 'breakpoints') return { policy: 'breakpoints', widths: breakpointWidths() };
	if (!parseWidths(spec)?.size) throw new Error(`widths "${spec}" is not "breakpoints", "full", a list (320,768) or a range (320..1440:8)`);
	return { policy: 'custom', widths: spec };
}

/** @param {string} widths @param {number} height */
function widthArgs(widths, height = 900) {
	if (/^\d+\.\.\d+(?::\d+)?$/.test(widths)) return ['--widths', widths, ...(height !== 900 ? ['--height', String(height)] : [])];
	return ['--viewport', [.../** @type {Set<number>} */ (parseWidths(widths))].sort((a, b) => a - b).map((w) => `${w}x${height}`).join(',')];
}

/**
 * One cssdiff layout result from the runs of one viewport's width groups: the first run that did not finish stands
 * for all of them.
 * @param {import('./cssdiff.mjs').RunResult[]} runs
 * @returns {import('./cssdiff.mjs').RunResult}
 */
export function mergeLayoutRuns(runs) {
	if (runs.length === 1) return runs[0];
	/** @type {any[]} */
	const pages = [];
	/** @type {Set<string>} */
	const viewports = new Set();
	let code = 0;
	for (const r of runs) {
		if (r.timedOut || r.spawnError || (r.code !== 0 && r.code !== 1)) return r;
		let json;
		try {
			json = JSON.parse(r.stdout);
		} catch {
			return r;
		}
		if ((json.errors ?? []).length) return r;
		pages.push(...(json.pages ?? []));
		for (const v of json.viewports ?? []) viewports.add(v);
		code = Math.max(code, /** @type {number} */ (r.code));
	}
	return { code, stdout: JSON.stringify({ viewports: [...viewports], pages, errors: [] }), stderr: '', timedOut: false };
}

/**
 * @param {string[] | undefined} patterns entry ids or globs (`*` matches any run of characters)
 * @returns {((id: string) => boolean) | undefined}
 */
export function entryFilter(patterns) {
	if (!patterns?.length) return undefined;
	const res = patterns.map((p) => new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`));
	return (id) => res.some((re) => re.test(id));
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
 * @param {number} [requireCoverage]
 * @param {SkipGuard} [guard] text blocks cssdiff skips (checks no rule on) per page, and the share that fails a page
 * @returns {Omit<StageResult, 'ms'>}
 */
export function readLayout(stage, viewport, r, expectedPages, timeout, requireCoverage, guard) {
	const result = readLayoutResult(stage, viewport, r, expectedPages, timeout, requireCoverage, guard?.modals);
	if (result.status === 'error') return result;
	let json;
	try {
		json = JSON.parse(r.stdout);
	} catch {
		return result;
	}
	/** @type {Record<string, number>} */
	const skipped = {};
	/** @type {Map<string, number>} */
	const reasons = new Map();
	/** @type {Finding[]} */
	const over = [];
	for (const p of /** @type {{ page: string, skipped?: { path?: string, element?: string, reason?: string }[] }[]} */ (json.pages ?? [])) {
		const unique = new Map((p.skipped ?? []).map((s) => [s.path ?? s.element ?? '', s.reason ?? 'unknown']));
		if (!unique.size) continue;
		const page = `${viewport}/${p.page}`;
		skipped[page] = unique.size;
		/** @type {Map<string, number>} */
		const own = new Map();
		for (const reason of unique.values()) {
			reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
			own.set(reason, (own.get(reason) ?? 0) + 1);
		}
		if (!guard) continue;
		const total = Math.max(guard.blocks(page), unique.size);
		const share = (unique.size / total) * 100;
		if (share <= guard.maxShare + 1e-9) continue;
		over.push({
			stage,
			rule: 'skipped',
			severity: 'error',
			message: `${unique.size} of ${total} text blocks skipped (${share.toFixed(0)}%, max ${guard.maxShare}%): ${[...own].map(([k, n]) => `${k} ${n}`).join(', ')}; cssdiff checks no rule on them`,
			page,
			...pageParts(page),
			path: 'skipped',
			measure: unique.size
		});
	}
	const blocks = Object.values(skipped).reduce((a, b) => a + b, 0);
	if (!blocks) return { ...result, skipped };
	const note = `${blocks} text block${blocks === 1 ? '' : 's'} skipped (not checked) on ${Object.keys(skipped).length} pages: ${[...reasons].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`;
	const findings = [...result.findings, ...over];
	const status = over.length && result.status === 'pass' ? 'fail' : result.status;
	return { ...result, status, summary: `${result.summary}; ${note}`, findings, skipped };
}

/** Elements with text of their own in a rendered page: what cssdiff lays out as text blocks. @param {string} html */
export function textBlocks(html) {
	let n = 0;
	for (const el of elements(parse(html))) {
		if (['script', 'style', 'title', 'head', 'template', 'noscript'].includes(el.tag)) continue;
		if (el.children.some((c) => 'text' in c && c.text.trim())) n++;
	}
	return n;
}

/**
 * @param {string} stage
 * @param {string} viewport
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} expectedPages
 * @param {number} timeout
 * @param {number} [requireCoverage]
 * @param {(page: string) => string[]} [modals] paths of the modal dialogs open on a page
 * @returns {Omit<StageResult, 'ms'>}
 */
function readLayoutResult(stage, viewport, r, expectedPages, timeout, requireCoverage, modals) {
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
	let inert = 0;
	for (const p of pages) {
		const page = `${viewport}/${p.page}`;
		const parts = pageParts(page);
		const open = modals?.(page) ?? [];
		for (const f of p.findings ?? []) {
			if (open.length && acrossModal(f, open)) {
				inert++;
				continue;
			}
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
				path: f.path,
				...(f.anchor ? { anchor: f.anchor } : {}),
				...(f.fingerprint ? { fingerprint: f.fingerprint } : {}),
				widths: formatWidths(f.widths),
				...(f.condition ? { condition: f.condition } : {}),
				...(f.role ? { role: f.role } : {}),
				...(f.selector ? { selector: f.selector } : {}),
				...(typeof f.measured === 'number' ? { measured: f.measured } : {}),
				...(typeof f.allowed === 'number' ? { allowed: f.allowed } : {}),
				...(typeof f.margin === 'number' ? { margin: f.margin } : {})
			});
		}
		if (requireCoverage === undefined) continue;
		if (!Array.isArray(p.coverage)) {
			findings.push({ stage, rule: 'contrast-coverage', severity: 'error', message: 'cssdiff reported no contrast coverage for this page', page, ...parts });
			continue;
		}
		for (const c of /** @type {{ theme: string | null, viewport_class: string, checked: number, verified: number }[]} */ (p.coverage)) {
			const pct = c.checked ? (c.verified / c.checked) * 100 : 100;
			if (pct + 0.001 >= requireCoverage) continue;
			findings.push({
				stage,
				rule: 'contrast-coverage',
				severity: 'error',
				message: `${c.viewport_class}${c.theme ? ` [${c.theme}]` : ''}: ${c.verified} of ${c.checked} texts verified (${pct.toFixed(1)}%), needs ${requireCoverage}%`,
				page,
				...parts,
				path: `${c.theme ?? ''}:${c.viewport_class}`,
				measure: Math.round((requireCoverage - pct) * 10) / 10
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
	const blocking = findings.filter((f) => f.severity === 'error' && f.rule !== 'contrast-coverage');
	const short = new Set(findings.filter((f) => f.rule === 'contrast-coverage').map((f) => f.page)).size;
	const warnings = findings.filter((f) => f.severity === 'warning').length;
	const inertNote = inert ? `; ${inert} finding${inert === 1 ? '' : 's'} pairing an open modal dialog with the inert page behind it left out` : '';
	if (r.code === 0 && short) {
		return { stage, status: 'error', summary: 'cssdiff exited 0 with contrast coverage under the requirement', findings, coverage };
	}
	if (r.code === 1) {
		const shortNote = short ? `; contrast coverage under ${requireCoverage}% on ${short} page${short === 1 ? '' : 's'}` : '';
		if (!blocking.length && !short && inert) {
			return { stage, status: 'pass', summary: `${pages.length} pages, ${warnings} warning${warnings === 1 ? '' : 's'}${inertNote}`, findings, coverage };
		}
		if (!blocking.length && !short) {
			return { stage, status: 'error', summary: `cssdiff exited 1 with no error finding and no coverage shortfall: ${tail || 'no reason given'}`, findings, coverage };
		}
		return {
			stage,
			status: 'fail',
			summary: `${blocking.length} error${blocking.length === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'} on ${pages.length} pages${shortNote}${inertNote}`,
			findings,
			coverage
		};
	}
	if (r.code !== 0) return { stage, status: 'error', summary: `cssdiff exited ${r.code}: ${tail}`, findings, coverage };
	return { stage, status: 'pass', summary: `${pages.length} pages, ${warnings} warning${warnings === 1 ? '' : 's'}${inertNote}`, findings, coverage };
}

const PAIRED = /^(?:hit area )?overlaps (.+)$/;

/** cssdiff's element label (`html > body > main > a.chip[2]`) as its XPath (`/html[1]/body[1]/main[1]/a[2]`). @param {string} label */
export function labelPath(label) {
	return label
		.split(' > ')
		.map((step) => `/${/^[\w-]+/.exec(step)?.[0] ?? ''}[${/\[(\d+)\]$/.exec(step)?.[1] ?? 1}]`)
		.join('');
}

/**
 * A browser makes the page behind a modal dialog inert: a pair finding (tap-target, overlap) between an element inside
 * an open modal and one outside it cannot happen there.
 * @param {{ rule?: string, subject?: string, path?: string, element?: string }} f
 * @param {string[]} modals XPaths of the open modal dialogs
 */
export function acrossModal(f, modals) {
	if (f.rule !== 'tap-target' && f.rule !== 'overlap') return false;
	const other = PAIRED.exec(f.subject ?? '')?.[1];
	const self = f.path ?? (f.element ? labelPath(f.element) : '');
	if (!other || !self) return false;
	const inside = (/** @type {string} */ p) => modals.some((m) => p === m || p.startsWith(`${m}/`));
	return inside(self) !== inside(labelPath(other));
}

/** XPaths of the dialogs and popovers the render opened. @param {string} html */
export function modalPaths(html) {
	if (!html.includes(MODAL_ATTRIBUTE)) return [];
	/** @param {import('./html.mjs').Element} el @returns {string} */
	const xpath = (el) => {
		const parent = /** @type {import('./html.mjs').Element} */ (el.parent);
		const same = parent.children.filter((c) => 'tag' in c && c.tag === el.tag);
		const step = `/${el.tag}[${same.indexOf(el) + 1}]`;
		return parent.tag === '#root' ? step : xpath(parent) + step;
	};
	return [...elements(parse(html))].filter((el) => el.attrs.has(MODAL_ATTRIBUTE)).map(xpath);
}

/**
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} expectedPages
 * @param {number} timeout
 * @param {number} [total] pages the checked ones stand for, identical copies included
 * @returns {Omit<StageResult, 'ms'>}
 */
export function readTokens(r, expectedPages, timeout, total = expectedPages) {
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
		value: f.value,
		measure: f.elements,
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
	if (r.code === 1) return { stage, status: 'fail', summary: `${off} value${off === 1 ? '' : 's'} off the scale on ${total} pages`, findings };
	if (r.code !== 0) return { stage, status: 'error', summary: `cssdiff exited ${r.code}: ${tail}`, findings };
	return { stage, status: 'pass', summary: `${total} pages, ${findings.length} near-duplicate${findings.length === 1 ? '' : 's'}`, findings };
}

/**
 * Adds a `data-allowance` error for every element of `pages` marked as carrying consumer data that carries none.
 * @param {Omit<StageResult, 'ms'>} result
 * @param {string} out
 * @param {string[]} pages
 * @returns {Omit<StageResult, 'ms'>}
 */
export function withDataMisuse(result, out, pages) {
	/** @type {Finding[]} */
	const misuse = [];
	for (const page of pages) {
		const file = join(out, page);
		if (!existsSync(file)) continue;
		const html = readFileSync(file, 'utf8');
		if (!html.includes(DATA_ATTRIBUTE)) continue;
		for (const m of allowData(html).misuse) {
			misuse.push({ stage: 'tokens', rule: 'data-allowance', severity: 'error', message: `${m.element}: ${m.message}`, page, ...pageParts(page), element: m.element });
		}
	}
	if (!misuse.length) return result;
	const note = `${misuse.length} ${DATA_ATTRIBUTE} mark${misuse.length === 1 ? '' : 's'} on an element without consumer data`;
	return { ...result, status: result.status === 'pass' ? 'fail' : result.status, summary: `${result.summary}; ${note}`, findings: [...result.findings, ...misuse] };
}

/**
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} timeout
 * @param {string} cwd
 * @returns {Omit<StageResult, 'ms'>}
 */
function readLint(r, timeout, cwd) {
	const result = readLintOutput(r, timeout, cwd);
	if (result.status === 'error') return result;
	const missing = [...COMPOSITION_RULES].filter((id) => !result.rules?.includes(id));
	if (missing.length) {
		return { ...result, status: 'error', summary: `tsumikit-lint ran without the composition rule${missing.length > 1 ? 's' : ''} ${missing.join(', ')}; they always run` };
	}
	return result;
}

/**
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} r
 * @param {number} timeout
 * @param {string} cwd
 * @returns {Omit<StageResult, 'ms'>}
 */
function readLintOutput(r, timeout, cwd) {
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
		file: relative(cwd, resolve(cwd, f.file)),
		line: f.line
	}));
	const rules = Array.isArray(json.rules) ? /** @type {string[]} */ (json.rules) : undefined;
	if (!rules) return { stage, status: 'error', summary: 'tsumikit-lint --json listed no rules', findings };
	const exempt = (/** @type {{ file: string, rules: string[] }[]} */ (json.exempt ?? [])).flatMap((e) =>
		e.rules.map((rule) => `${rule} ${relative(cwd, resolve(cwd, e.file))}`)
	);
	if (r.code === 0 && findings.length === 0) return { stage, status: 'pass', summary: `no problems in ${json.files} files`, findings, rules, exempt };
	if (r.code === 1) return { stage, status: 'fail', summary: `${findings.length} problem${findings.length === 1 ? '' : 's'} in ${json.files} files`, findings, rules, exempt };
	return { stage, status: 'error', summary: `tsumikit-lint exited ${r.code}`, findings, rules, exempt };
}

/**
 * The kit's default constraints with the consumer's file over them: an entry with the same `name` replaces the default.
 * @param {string | undefined} file
 * @param {boolean} defaults
 * @returns {Record<string, Record<string, unknown>[]>}
 */
export function mergeConstraints(file, defaults = true, allowShowcase = false) {
	/** @param {string} f */
	const read = (f) => {
		let json;
		try {
			json = JSON.parse(readFileSync(f, 'utf8'));
		} catch (e) {
			throw new Error(`cannot read constraints ${f}: ${/** @type {Error} */ (e).message}`);
		}
		const extra = Object.keys(json ?? {}).filter((k) => k !== 'constraints');
		if (extra.length) throw new Error(`${f}: unknown key${extra.length > 1 ? 's' : ''} ${extra.join(', ')} (expected "constraints")`);
		const c = json.constraints ?? {};
		for (const [k, v] of Object.entries(c)) {
			if (!CONSTRAINT_KINDS.includes(k)) throw new Error(`${f}: unknown constraint "${k}" (expected one of: ${CONSTRAINT_KINDS.join(', ')})`);
			if (!Array.isArray(v)) throw new Error(`${f}: constraints.${k} must be a list`);
		}
		return /** @type {Record<string, Record<string, unknown>[]>} */ (c);
	};
	const base = defaults ? read(DEFAULT_CONSTRAINTS) : {};
	const own = file ? read(file) : {};
	/** @type {Record<string, Record<string, unknown>[]>} */
	const merged = {};
	for (const kind of CONSTRAINT_KINDS) {
		const mine = own[kind] ?? [];
		const names = new Set(mine.map((e) => e.name).filter(Boolean));
		let list = [...(base[kind] ?? []).filter((e) => !names.has(e.name)), ...mine];
		if (allowShowcase && kind === 'action-rows') list = list.map((e) => ({ ...e, ignore: e.ignore ? `${e.ignore}, ${SHOWCASE}` : SHOWCASE }));
		if (list.length) merged[kind] = list;
	}
	return merged;
}

/**
 * The contrast exceptions that excused text on each page, as `scope.exceptionPages`. cssdiff names an excused text by
 * its exception's reason, so exceptions sharing a reason each count on every page one of them matched; none when no
 * stage reported contrast coverage, which leaves any added exception judged as checking less.
 * @param {Pick<StageResult, 'coverage'>[]} stages
 * @param {Record<string, unknown>[]} exceptions
 * @returns {{ exceptionPages?: Record<string, string[]> }}
 */
export function withExceptionPages(stages, exceptions) {
	const selectors = exceptions.map((e) => String(e.selector));
	/** @type {Map<string, string[]>} */
	const byReason = new Map();
	for (const e of exceptions) byReason.set(String(e.reason), [...(byReason.get(String(e.reason)) ?? []), String(e.selector)]);
	/** @type {[string, string[]][]} */
	const out = [];
	let reported = false;
	for (const r of stages) {
		if (!r.coverage || typeof r.coverage !== 'object') continue;
		reported = true;
		for (const [page, list] of Object.entries(r.coverage)) {
			/** @type {Set<string>} */
			const matched = new Set();
			for (const c of Array.isArray(list) ? list : []) {
				for (const x of c?.exceptions ?? []) for (const s of byReason.get(String(x?.reason)) ?? selectors) matched.add(s);
			}
			if (matched.size) out.push([page, [...matched].sort()]);
		}
	}
	return reported ? { exceptionPages: Object.fromEntries(out.sort(([a], [b]) => (a < b ? -1 : 1))) } : {};
}

/**
 * @param {Record<string, Record<string, unknown>[]>} merged
 * @param {boolean} defaults whether the kit's defaults are in `merged`
 */
export function constraintRecords(merged, defaults = true) {
	const kit = defaults ? mergeConstraints(undefined, true) : {};
	return Object.entries(merged)
		.filter(([kind]) => kind !== 'contrast-exceptions')
		.flatMap(([kind, list]) =>
			list.map((e) => {
				const { max, min, ...rest } = e;
				const m = kind === 'repeated-actions' ? (max ?? 1) : max;
				return {
					kind,
					id: stable(rest),
					...((kit[kind] ?? []).some((d) => stable(d) === stable(e)) ? { kit: true } : {}),
					...(typeof m === 'number' ? { max: m } : {}),
					...(typeof min === 'number' ? { min } : {})
				};
			})
		);
}

const KIT_CODE = (() => {
	const files = [
		...readdirSync(HERE).map((f) => join(HERE, f)),
		...readdirSync(join(HERE, '..', 'lint'), { recursive: true, withFileTypes: true })
			.filter((d) => d.isFile() && d.name.endsWith('.mjs'))
			.map((d) => join(d.parentPath, d.name))
	]
		.filter((f) => /\.(mjs|json)$/.test(f))
		.sort();
	return sha(files.map((f) => sha(readFileSync(f))).join(''));
})();

/**
 * @typedef {{
 *   dir: string, file?: string, env?: NodeJS.ProcessEnv, onStage?: (result: StageResult) => void,
 *   entries?: string[], fullSweep?: boolean, cache?: boolean | { render?: boolean, cssdiff?: boolean },
 *   onWait?: (holder: { pid: number, since: string }) => void,
 * }} CheckOptions
 */

/**
 * Runs every stage. One run at a time per output directory: a second run on the same `out` waits for the first,
 * then reuses what it rendered and checked.
 * @param {CheckConfig} config
 * @param {CheckOptions} options
 */
export async function runCheck(config, options) {
	const out = resolve(options.dir, config.out ?? '.tsumikit/render');
	const release = await lockOut(out, { timeout: (config.timeout ?? 300) * 3000, onWait: options.onWait });
	try {
		return await runUnlocked(config, options);
	} finally {
		release();
	}
}

/**
 * @param {CheckConfig} config
 * @param {CheckOptions} options
 */
async function runUnlocked(config, options) {
	const { dir } = options;
	const env = options.env ?? process.env;
	const at = (/** @type {string} */ p) => resolve(dir, p);
	const timeout = (config.timeout ?? 300) * 1000;
	const out = at(config.out ?? '.tsumikit/render');
	const { policy: widthPolicy, widths } = resolveWidths(config.widths, options.fullSweep);
	const only = entryFilter(options.entries);
	const cacheOpt = options.cache ?? true;
	const renderCache = typeof cacheOpt === 'object' ? cacheOpt.render !== false : cacheOpt;
	const useCache = typeof cacheOpt === 'object' ? cacheOpt.cssdiff !== false : cacheOpt;
	const cd = config.cssdiff ?? {};
	const failOn = cd.failOn ?? [];
	const baselineFile = config.baseline ? at(config.baseline) : null;
	/** @type {StageResult[]} */
	const results = [];

	/** @type {import('./baseline.mjs').Baseline | null} */
	let baseline = null;
	let baselineError = '';
	if (baselineFile) {
		try {
			baseline = readBaseline(baselineFile);
		} catch (e) {
			baselineError = /** @type {Error} */ (e).message;
		}
	}
	/** @param {Finding} f */
	const blocking = (f) =>
		f.severity === 'error' &&
		(!f.stage.startsWith('layout:') || !failOn.length || failOn.includes(f.rule) || f.rule === 'contrast-coverage' || f.rule === 'skipped');

	/** @param {Omit<StageResult, 'ms'>} r */
	const judgeStage = (r) => {
		if (!baseline || !BASELINED.has(r.stage)) return r;
		const find = matcher(baseline.findings.filter((e) => e.stage === r.stage));
		const blockers = r.findings.filter(blocking);
		const verdict = new Map(aggregate(blockers).map((e) => [e.key, judge(find(e), e)]));
		for (const f of blockers) {
			const v = verdict.get(fingerprint(f).key);
			f.baseline = v === 'worse' ? 'worse' : v === 'new' ? 'new' : 'known';
		}
		const known = blockers.filter((f) => f.baseline === 'known').length;
		if (!known) return r;
		const open = blockers.length - known;
		if (r.status === 'fail' && open === 0) return { ...r, status: /** @type {const} */ ('pass'), summary: `${r.summary}; all ${known} in the baseline` };
		return { ...r, summary: `${r.summary}; ${known} in the baseline` };
	};
	/** @param {Omit<StageResult, 'ms'>} r @param {number} start */
	const emit = (r, start) => {
		const full = { ...judgeStage(r), ms: Math.round(performance.now() - start) };
		results.push(full);
		options.onStage?.(full);
		return full;
	};

	/** @type {Record<string, Record<string, unknown>[]>} */
	let constraints = {};
	let constraintsError = '';
	const constraintsFile = join(out, 'constraints.json');
	try {
		constraints = mergeConstraints(cd.config ? at(cd.config) : undefined, cd.defaults !== false, cd.allowShowcase === true);
		mkdirSync(out, { recursive: true });
		writeFileSync(constraintsFile, `${JSON.stringify({ constraints }, null, '\t')}\n`);
	} catch (e) {
		constraintsError = /** @type {Error} */ (e).message;
		emit({ stage: 'constraints', status: 'error', summary: constraintsError, findings: [] }, performance.now());
	}

	const lintPaths = config.lint === false ? [] : (config.lint?.paths ?? ['src']);
	const lintConfig = config.lint === false ? null : config.lint?.config ? at(config.lint.config) : existsSync(at('tsumikit-lint.config.json')) ? at('tsumikit-lint.config.json') : null;
	const lintStage = (async () => {
		const start = performance.now();
		if (config.lint === false) return emit({ stage: 'lint', status: 'skipped', summary: 'disabled in the config', findings: [] }, start);
		if (lintConfig && !existsSync(lintConfig)) return emit({ stage: 'lint', status: 'error', summary: `no lint config at ${config.lint?.config}`, findings: [] }, start);
		const args = [
			LINT_CLI,
			'--json',
			...(lintConfig ? ['--config', lintConfig] : []),
			...(config.lint?.rules?.length ? ['--rule', config.lint.rules.join(',')] : []),
			...(config.lint?.disable?.length ? ['--disable', config.lint.disable.join(',')] : []),
			...lintPaths
		];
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
				renderSite({ manifest: at(config.manifest), root: config.root ? at(config.root) : undefined, out, themes: config.themes, only, cache: renderCache }),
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
		'--config',
		constraintsFile,
		...(cd.requireContrastCoverage !== undefined ? ['--require-contrast-coverage', String(cd.requireContrastCoverage)] : []),
		...(cd.stress?.length ? ['--stress', cd.stress.join(',')] : []),
		...(failOn.length ? ['--fail-on', failOn.join(',')] : []),
		...(cd.fontDirs ?? []).flatMap((d) => ['--font-dir', at(d)])
	];
	/** @type {Promise<unknown>[]} */
	const cssdiffStages = [];
	const why = !tool.ok ? 'cssdiff is unavailable' : !report ? 'the render did not finish' : null;
	const bin = tool.ok ? tool.path : '';
	const toolId = tool.ok ? `${tool.version} ${hashFile(tool.path)}` : '';
	const fonts = (cd.fontDirs ?? []).map((d) => [d, existsSync(at(d)) ? readdirSync(at(d), { recursive: true }).map(String).sort().map((f) => [f, hashFile(join(at(d), f))]) : 'missing']);
	const parallel = cd.parallel ?? defaultParallelism();
	const pool = createPool(parallel);
	const jobs = jobsOf(cd);
	const maxSkipped = cd.maxSkippedShare ?? 5;
	/** @type {SkipGuard} */
	const guard = {
		maxShare: maxSkipped,
		blocks: (page) => (existsSync(join(out, page)) ? textBlocks(readFileSync(join(out, page), 'utf8')) : 0),
		modals: (page) => (existsSync(join(out, page)) ? modalPaths(readFileSync(join(out, page), 'utf8')) : [])
	};
	/** @param {Omit<StageResult, 'ms'>} r @param {number} cached @param {number} checked */
	const cacheNote = (r, cached, checked) => (cached ? { ...r, summary: `${r.summary}; ${checked} checked, ${cached} unchanged since the last run` } : r);
	/** @type {Map<string, string>} */
	const ownWidths = new Map();
	for (const e of report?.entries ?? []) for (const [vp, spec] of Object.entries(e.widths ?? {})) ownWidths.set(`${vp}/${e.id}`, spec);
	const tokensOn = cd.tokens !== false && !why;
	/** @type {Promise<Awaited<ReturnType<typeof layoutRun>>[]>} */
	let desktopRuns = Promise.resolve([]);
	/** @type {string[]} */
	let censusPages = [];
	for (const vp of /** @type {const} */ (['phone', 'desktop'])) {
		const stage = `layout:${vp}`;
		if (why || constraintsError) {
			blocked(stage, why ?? 'the constraints file is invalid');
			continue;
		}
		const pages = /** @type {import('./render.mjs').RenderReport} */ (report).pages[vp];
		if (pages.length === 0) {
			if (/** @type {import('./render.mjs').RenderReport} */ (report).errors.length) blocked(stage, `no ${vp} page rendered`);
			else emit({ stage, status: 'skipped', summary: `no ${vp} entries in the manifest`, findings: [] }, performance.now());
			continue;
		}
		/** @type {Map<string, string[]>} */
		const groups = new Map();
		for (const p of pages) {
			const spec = ownWidths.get(p.replace(/\.[^./]+\.html$/, '')) ?? '';
			groups.set(spec, [...(groups.get(spec) ?? []), p]);
		}
		const start = performance.now();
		const runs = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([spec, group]) => {
			const sized = spec ? spec : vp === 'desktop' ? widths : '';
			const viewportArgs = vp === 'phone' ? ['--device', 'mobile', ...(spec ? widthArgs(spec, 844) : [])] : widthArgs(sized);
			return layoutRun({
				bin,
				tool: toolId,
				stage: spec ? `${stage}@${sha(spec).slice(0, 12)}` : stage,
				out,
				pages: group,
				args: [...viewportArgs, ...common],
				key: { constraints, fonts },
				failOn,
				requireCoverage: cd.requireContrastCoverage,
				jobs: jobs ?? undefined,
				shards: cd.shards ?? (jobs ? parallel * 2 : 1),
				timeout,
				widths: sized ? /** @type {Set<number>} */ (parseWidths(sized)).size : 2,
				cwd: dir,
				env,
				pool,
				cache: useCache,
				partial: Boolean(only),
				census: vp === 'desktop' && tokensOn
			});
		});
		if (vp === 'desktop' && tokensOn) {
			desktopRuns = Promise.all(runs);
			censusPages = pages;
		}
		cssdiffStages.push(
			Promise.all(runs).then((done) => {
				const merged = mergeLayoutRuns(done.map((d) => d.r));
				const cached = done.reduce((n, d) => n + d.cached, 0);
				const checked = done.reduce((n, d) => n + d.checked, 0);
				const used = Math.max(...done.map((d) => d.timeout));
				return emit(cacheNote(readLayout(stage, vp, merged, pages.length, used, cd.requireContrastCoverage, guard), cached, checked), start);
			})
		);
	}
	const scale = cd.scale === undefined ? 'site' : cd.scale;
	if (cd.tokens === false) emit({ stage: 'tokens', status: 'skipped', summary: 'disabled in the config', findings: [] }, performance.now());
	else if (why) blocked('tokens', why);
	else if (/** @type {import('./render.mjs').RenderReport} */ (report).pages.phone.length + /** @type {import('./render.mjs').RenderReport} */ (report).pages.desktop.length === 0) {
		blocked('tokens', 'no page rendered');
	} else {
		const r = /** @type {import('./render.mjs').RenderReport} */ (report);
		const pages = [...r.pages.phone, ...r.pages.desktop];
		const args = scale ? ['--scale', scale === 'site' ? 'site' : at(scale)] : [];
		const start = performance.now();
		const plan = tokensPlan(out, pages, censusPages);
		const ownDir = join(out, '.cssdiff-tokens');
		writeOwn(out, ownDir, plan.own);
		/** @type {Map<string, string[]>} */
		const ownByViewport = new Map();
		for (const p of plan.own.keys()) ownByViewport.set(p.split('/')[0], [...(ownByViewport.get(p.split('/')[0]) ?? []), p]);
		const ownRuns = Promise.all(
			[...ownByViewport].map(([vp, group]) =>
				layoutRun({
					bin,
					tool: toolId,
					stage: `tokens-census:${vp}`,
					out,
					from: ownDir,
					pages: group,
					args: ['--rule', 'zoom-blocked', '--state', 'none'],
					key: null,
					failOn: [],
					jobs: jobs ?? undefined,
					shards: cd.shards ?? (jobs ? parallel * 2 : 1),
					timeout,
					widths: 3,
					cwd: dir,
					env,
					pool,
					cache: useCache,
					partial: Boolean(only),
					census: true
				})
			)
		);
		cssdiffStages.push(
			Promise.all([desktopRuns, ownRuns]).then(async ([twins, own]) => {
				const broken = own.find((o) => !o.census);
				if (broken) return emit(readTokens(broken.r, plan.distinct.length, broken.timeout), start);
				if (twins.some((t) => !t.census)) return blocked('tokens', 'layout:desktop did not finish, and its run takes the tokens census');
				const { r: r2, cached, timeout: used } = await tokensRun({
					bin,
					tool: toolId,
					out,
					plan,
					twins: twins.map((t) => /** @type {import('./cssdiff.mjs').Census} */ (t.census)),
					own: own.map((o) => /** @type {import('./cssdiff.mjs').Census} */ (o.census)),
					args,
					key: { allow: DATA_ATTRIBUTE, scale: scale && scale !== 'site' ? hashFile(at(scale)) : scale },
					timeout,
					cwd: dir,
					env,
					cache: useCache,
					partial: Boolean(only)
				});
				const read = withDataMisuse(readTokens(r2, plan.distinct.length, used, pages.length), out, pages);
				const notes = [
					...(plan.copies ? [`${plan.copies} page${plan.copies === 1 ? '' : 's'} identical to another checked once`] : []),
					...(cached ? ['no page changed since the last run'] : [])
				];
				emit(notes.length ? { ...read, summary: [read.summary, ...notes].join('; ') } : read, start);
			})
		);
	}
	const lint = await lintStage;
	await Promise.all(cssdiffStages);

	/** @type {import('./baseline.mjs').Scope} */
	const scope = {
		lintRules: lint.rules ? [...lint.rules].sort() : null,
		lintPaths: [...lintPaths].sort(),
		lintExempt: [...(lint.exempt ?? [])].sort(),
		pages: report ? [...report.pages.phone, ...report.pages.desktop].sort() : [],
		widths,
		...(ownWidths.size ? { entryWidths: Object.fromEntries([...ownWidths].sort(([a], [b]) => (a < b ? -1 : 1))) } : {}),
		stress: [...(cd.stress ?? [])].sort(),
		failOn: [...failOn].sort(),
		constraints: constraintRecords(constraints, cd.defaults !== false),
		contrastExceptions: (constraints['contrast-exceptions'] ?? []).map((e) => String(e.selector)).sort(),
		...withExceptionPages(results, constraints['contrast-exceptions'] ?? []),
		requireContrastCoverage: cd.requireContrastCoverage ?? null,
		skipped: Object.fromEntries(
			results
				.flatMap((r) => Object.entries(r.skipped ?? {}))
				.sort(([a], [b]) => (a < b ? -1 : 1))
		),
		maxSkippedShare: maxSkipped,
		tokens: cd.tokens === false || !scale ? false : scale === 'site' ? 'site' : relative(dir, at(scale))
	};
	const current = aggregate(results.filter((r) => BASELINED.has(r.stage)).flatMap((r) => r.findings.filter(blocking)));
	/** @type {ReturnType<typeof compare> | null} */
	let comparison = null;
	if (baselineFile) {
		const start = performance.now();
		const unfinished = results.filter((r) => r.status === 'error' || r.status === 'blocked').map((r) => r.stage);
		if (baselineError) emit({ stage: 'baseline', status: 'error', summary: baselineError, findings: [] }, start);
		else if (!baseline) {
			emit({ stage: 'baseline', status: 'skipped', summary: `no ${config.baseline} yet: every finding fails (--update-baseline records them)`, findings: [] }, start);
		} else if (only) {
			emit({ stage: 'baseline', status: 'skipped', summary: '--entries checks part of the manifest: findings are matched one by one, the baseline is compared on full runs', findings: [] }, start);
		} else if (unfinished.length) {
			emit({ stage: 'baseline', status: 'blocked', summary: `cannot compare: ${unfinished.join(', ')} did not finish`, findings: [] }, start);
		} else {
			comparison = compare(baseline, current, scope);
			/** @type {Finding[]} */
			const findings = [
				...comparison.dropped.map((d) => ({ stage: 'baseline', rule: 'checks-less', severity: 'error', message: d })),
				...comparison.fixed.map((e) => ({ stage: 'baseline', rule: 'fixed', severity: 'error', message: `${e.rule} ${e.where}: gone, prune it`, file: undefined })),
				...comparison.improved.map((c) => ({ stage: 'baseline', rule: 'improved', severity: 'error', message: `${c.rule} ${c.where}: ${c.was} → ${c.now}, record it` }))
			];
			const bits = [
				`${baseline.findings.length} recorded`,
				comparison.new.length ? `${comparison.new.length} new` : '',
				comparison.worse.length ? `${comparison.worse.length} worse` : '',
				comparison.fixed.length ? `${comparison.fixed.length} fixed` : '',
				comparison.improved.length ? `${comparison.improved.length} improved` : '',
				comparison.dropped.length ? `checks less than recorded (${comparison.dropped.length})` : '',
				...comparison.allowances,
				comparison.legacy ? `read a version ${baseline.version} file by its old keys: --update-baseline rewrites it as version ${BASELINE_VERSION}` : ''
			].filter(Boolean);
			const stale = comparison.fixed.length + comparison.improved.length;
			emit(
				{
					stage: 'baseline',
					status: comparison.dropped.length || stale ? 'fail' : 'pass',
					summary: `${bits.join(', ')}${stale && !comparison.dropped.length ? '; run tsumikit-check --update-baseline to shrink it' : ''}`,
					findings
				},
				start
			);
		}
	}

	const order = ['lint', 'cssdiff', 'render', 'constraints', 'layout:phone', 'layout:desktop', 'tokens', 'baseline'];
	results.sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage));
	const ok = results.every((r) => r.status === 'pass' || r.status === 'skipped');

	const effective = {
		manifest: config.manifest,
		out: relative(dir, out) || '.',
		themes: config.themes ?? null,
		widths,
		widthPolicy,
		entries: options.entries?.length ? [...options.entries] : null,
		baseline: config.baseline ?? null,
		lint:
			config.lint === false
				? false
				: { paths: lintPaths, rules: config.lint?.rules ?? [], disable: config.lint?.disable ?? [], ran: lint.rules ?? null, config: lintConfig ? relative(dir, lintConfig) : null },
		cssdiff: { ...cd, min: MIN_CSSDIFF, constraints: constraints, jobs: jobsOf(cd) }
	};
	/** @type {Map<string, string>} */
	const files = new Map();
	const hashOf = (/** @type {string} */ f) => (existsSync(f) ? sha(readFileSync(f)) : 'missing');
	if (options.file) files.set(options.file, hashOf(options.file));
	for (const [f, h] of Object.entries(report?.inputs.files ?? {})) files.set(f, h);
	if (lintPaths.length) {
		for (const f of await collectFiles(lintPaths.map(at).filter((p) => existsSync(p)))) files.set(resolve(f), hashOf(f));
		const lintFile = lintConfig ?? at('tsumikit-lint.config.json');
		files.set(lintFile, hashOf(lintFile));
	}
	if (cd.config) files.set(at(cd.config), hashOf(at(cd.config)));
	if (scale && scale !== 'site') files.set(at(scale), hashOf(at(scale)));
	if (baselineFile) files.set(baselineFile, hashOf(baselineFile));
	const tools = { node: process.version, kit: KIT_CODE, cssdiff: tool.ok ? tool.version : null, render: report?.inputs.tool ?? null };
	const sortedFiles = Object.fromEntries([...files].map(([f, h]) => [relative(dir, f), h]).sort(([a], [b]) => (a < b ? -1 : 1)));
	const digest = sha(stable({ files: sortedFiles, tools, config: effective }));

	return {
		ok,
		config: effective,
		stages: results,
		inputs: { digest, tools, files: sortedFiles },
		inputFiles: [...files.keys()],
		baseline: { file: baselineFile, scope, current, comparison }
	};
}

/**
 * cssdiff --jobs per layout call; by default none, so cssdiff uses every CPU in one call per viewport. With a number,
 * the pages to check are split into shards run side by side instead.
 * @param {NonNullable<CheckConfig['cssdiff']>} cd
 */
const jobsOf = (cd) => cd.jobs ?? null;

const SHOWN = 12;

/** @param {number} n @param {string} one @param {string} [many] */
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Why each stage that did not pass failed, one line per stage: what a non-zero exit names.
 * @param {StageResult[]} stages
 * @returns {string[]}
 */
export function failReasons(stages) {
	/** @type {string[]} */
	const out = [];
	for (const r of stages) {
		if (r.status === 'pass' || r.status === 'skipped') continue;
		const first = r.summary.split('\n')[0];
		if (r.status !== 'fail') {
			out.push(`${r.stage} ${r.status}: ${first}`);
			continue;
		}
		const open = r.findings.filter((f) => f.severity === 'error' && f.baseline !== 'known');
		/** @type {Map<string, Finding[]>} */
		const byRule = new Map();
		for (const f of open) byRule.set(f.rule, [...(byRule.get(f.rule) ?? []), f]);
		/** @type {string[]} */
		const bits = [];
		const pagesOf = (/** @type {Finding[]} */ fs) => new Set(fs.map((f) => f.page)).size;
		for (const [rule, fs] of byRule) {
			if (rule === 'contrast-coverage') {
				const need = /needs ([\d.]+)%/.exec(fs.find((f) => /needs [\d.]+%/.test(f.message))?.message ?? '')?.[1];
				bits.push(`contrast coverage under ${need ? `${need}%` : 'the requirement'} on ${count(pagesOf(fs), 'page')}`);
			} else if (rule === 'skipped') bits.push(`too many text blocks skipped on ${count(pagesOf(fs), 'page')}`);
			else if (rule === 'checks-less') bits.push(`checks less than the baseline: ${fs.map((f) => f.message).join('; ')}`);
			else if (rule === 'fixed') bits.push(`${count(fs.length, 'recorded finding')} fixed, prune with --update-baseline`);
			else if (rule === 'improved') bits.push(`${count(fs.length, 'recorded finding')} improved, record with --update-baseline`);
			else if (r.stage === 'render') bits.push(`${count(fs.length, 'entry', 'entries')} failed to render`);
			else bits.push(`${fs.length} ${rule}${fs.some((f) => f.baseline === 'new' || f.baseline === 'worse') ? ` (${fs.filter((f) => f.baseline === 'new').length} new, ${fs.filter((f) => f.baseline === 'worse').length} worse than the baseline)` : ''}`);
		}
		out.push(`${r.stage}: ${bits.length ? bits.join(', ') : first}`);
	}
	return out;
}

/** @param {StageResult} r */
export function formatStage(r) {
	const mark = { pass: 'ok', fail: 'FAIL', error: 'ERROR', blocked: 'BLOCKED', skipped: 'skip' }[r.status];
	const head = `${mark.padEnd(7)} ${r.stage.padEnd(14)} ${r.summary.split('\n')[0]}  (${(r.ms / 1000).toFixed(1)}s)`;
	const lines = [head, ...r.summary.split('\n').slice(1).map((l) => `        ${l}`)];
	const shown = r.findings.filter((f) => f.severity === 'error' && f.baseline !== 'known');
	for (const f of shown.slice(0, SHOWN)) {
		const where = f.file
			? `${f.file}:${f.line}`
			: f.page
				? `${f.page}${f.element ? ` ${f.element}` : ''}`
				: (f.entry ?? '');
		const extra = [f.viewport && f.page && !f.page.startsWith(`${f.viewport}/`) ? f.viewport : '', f.widths ?? '', f.baseline === 'worse' ? '(worse than the baseline)' : '']
			.filter(Boolean)
			.join(' ');
		lines.push(`        ${f.rule.padEnd(16)} ${where}  ${f.message}${extra ? `  ${extra}` : ''}`);
	}
	if (shown.length > SHOWN) lines.push(`        … ${shown.length - SHOWN} more (--json lists all)`);
	return lines.join('\n');
}

/**
 * Shrinks the baseline to the run's findings, or writes the first one. Refused when the run has a new or worse
 * finding, checks less than the file records, or a stage did not finish.
 * @param {Awaited<ReturnType<typeof runCheck>>} result
 * @returns {{ ok: boolean, message: string }}
 */
export function updateBaseline(result) {
	const { file, scope, current, comparison } = result.baseline;
	if (!file) return { ok: false, message: 'the config names no "baseline" file' };
	if (result.config.entries) return { ok: false, message: 'not written: --entries checks part of the manifest; a baseline is written from full runs only' };
	const unfinished = result.stages.filter((r) => r.stage !== 'baseline' && (r.status === 'error' || r.status === 'blocked'));
	if (unfinished.length) return { ok: false, message: `not written: ${unfinished.map((r) => `${r.stage} ${r.status}`).join(', ')}` };
	const render = result.stages.find((r) => r.stage === 'render');
	if (render?.status === 'fail') return { ok: false, message: 'not written: the render failed; a failed render is fixed, never recorded' };
	const baselineStage = result.stages.find((r) => r.stage === 'baseline');
	if (baselineStage?.status === 'error') return { ok: false, message: `not written: ${baselineStage.summary}` };
	const existed = existsSync(file);
	if (existed && !comparison) return { ok: false, message: 'not written: the run was not compared with the baseline' };
	if (comparison) {
		const refusals = [
			...comparison.new.map((e) => `new: ${e.rule} ${e.where}`),
			...comparison.worse.map((c) => `worse: ${c.rule} ${c.where} (${c.was} → ${c.now})`),
			...comparison.dropped.map((d) => `checks less: ${d}`)
		];
		if (refusals.length) {
			return { ok: false, message: `not written: a baseline only shrinks.\n${refusals.slice(0, 20).map((r) => `  ${r}`).join('\n')}${refusals.length > 20 ? `\n  … ${refusals.length - 20} more` : ''}` };
		}
	}
	writeBaseline(file, { version: BASELINE_VERSION, scope, findings: current });
	if (!comparison) return { ok: true, message: `wrote ${relative(process.cwd(), file)}: ${current.length} finding${current.length === 1 ? '' : 's'} recorded` };
	return {
		ok: true,
		message: `wrote ${relative(process.cwd(), file)}: ${comparison.fixed.length} fixed removed, ${comparison.improved.length} improved lowered, ${current.length} left${comparison.allowances.map((a) => `; recorded ${a}`).join('')}`
	};
}
