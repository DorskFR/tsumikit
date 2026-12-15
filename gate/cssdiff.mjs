import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { allowData, DATA_ATTRIBUTE } from './data-allowance.mjs';

export const CACHE_VERSION = 2;
export const MS_PER_CHECK = 50;
export const CACHED_TOOLS = 4;

/**
 * @typedef {{ code: number | null, stdout: string, stderr: string, timedOut: boolean, spawnError?: Error }} RunResult
 * @typedef {<T>(task: () => Promise<T>) => Promise<T>} Pool
 */

/** @param {string | Buffer} data */
const sha = (data) => createHash('sha256').update(data).digest('hex');

/** @param {unknown} value @returns {string} */
export function stable(value) {
	if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
	if (value && typeof value === 'object') {
		return `{${Object.keys(value)
			.sort()
			.map((k) => `${JSON.stringify(k)}:${stable(/** @type {Record<string, unknown>} */ (value)[k])}`)
			.join(',')}}`;
	}
	return JSON.stringify(value) ?? 'undefined';
}

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ cwd?: string, timeout?: number, env?: NodeJS.ProcessEnv }} [opts]
 * @returns {Promise<RunResult>}
 */
export function run(cmd, args, opts = {}) {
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

/** @param {number} limit @returns {Pool} */
export function createPool(limit) {
	let active = 0;
	/** @type {(() => void)[]} */
	const queue = [];
	const next = () => {
		if (active >= limit) return;
		const start = queue.shift();
		if (!start) return;
		active++;
		start();
	};
	return (task) =>
		new Promise((resolve, reject) => {
			queue.push(() =>
				task()
					.then(resolve, reject)
					.finally(() => {
						active--;
						next();
					})
			);
			next();
		});
}

export const defaultParallelism = () => availableParallelism();

/** @param {string} file */
export const hashFile = (file) => (existsSync(file) ? sha(readFileSync(file)) : 'missing');

/**
 * A directory holding only `pages` (hard links, `phone/x.html`) and each viewport's assets (a symlink), so one
 * cssdiff call checks exactly those pages.
 * @param {string} out the render output
 * @param {string} dir
 * @param {string[]} pages
 */
export function linkSite(out, dir, pages) {
	rmSync(dir, { recursive: true, force: true });
	for (const p of pages) {
		const vp = p.split('/')[0];
		const target = join(dir, p);
		mkdirSync(dirname(target), { recursive: true });
		try {
			linkSync(join(out, p), target);
		} catch {
			copyFileSync(join(out, p), target);
		}
		const assets = join(dir, vp, 'assets');
		if (!existsSync(assets) && existsSync(join(out, vp, 'assets'))) symlinkSync(join(out, vp, 'assets'), assets, 'dir');
	}
}

/**
 * The cache directory of one cssdiff binary (version and content hash): runs with other binaries on the same output
 * keep their own results. Only the CACHED_TOOLS most recently used binaries keep theirs.
 * @param {string} out
 * @param {string} tool
 */
export function cacheDir(out, tool) {
	const root = join(out, '.cssdiff-cache');
	const dir = join(root, sha(tool).slice(0, 16));
	mkdirSync(dir, { recursive: true });
	const now = new Date();
	utimesSync(dir, now, now);
	const entries = readdirSync(root, { withFileTypes: true });
	for (const f of entries) if (!f.isDirectory()) rmSync(join(root, f.name), { force: true });
	const others = entries
		.filter((d) => d.isDirectory() && join(root, d.name) !== dir)
		.map((d) => ({ path: join(root, d.name), used: statSync(join(root, d.name)).mtimeMs }))
		.sort((a, b) => b.used - a.used);
	for (const old of others.slice(CACHED_TOOLS - 1)) rmSync(old.path, { recursive: true, force: true });
	return dir;
}

/** @param {string} file @returns {any} */
function readJson(file) {
	try {
		return JSON.parse(readFileSync(file, 'utf8'));
	} catch {
		return null;
	}
}

/** @param {string} file @param {unknown} data */
function writeJson(file, data) {
	mkdirSync(dirname(file), { recursive: true });
	const tmp = `${file}.${process.pid}.tmp`;
	writeFileSync(tmp, JSON.stringify(data));
	renameSync(tmp, file);
}

/**
 * The exit code cssdiff layout gives these pages: 1 when an error of a failing rule or a coverage shortfall is in them.
 * @param {{ findings?: { severity: string, rule: string }[], coverage?: unknown }[]} pages
 * @param {string[]} failOn
 * @param {number | undefined} requireCoverage
 */
export function layoutCode(pages, failOn, requireCoverage) {
	const failing = pages.some(
		(p) =>
			(p.findings ?? []).some((f) => f.severity === 'error' && (!failOn.length || failOn.includes(f.rule))) ||
			(requireCoverage !== undefined &&
				Array.isArray(p.coverage) &&
				/** @type {{ checked: number, verified: number }[]} */ (p.coverage).some(
					(c) => (c.checked ? (c.verified / c.checked) * 100 : 100) + 0.001 < requireCoverage
				))
	);
	return failing ? 1 : 0;
}

/**
 * Splits pages into `count` groups of about the same total size.
 * @param {string[]} pages
 * @param {number} count
 * @param {(page: string) => number} size
 */
export function shard(pages, count, size) {
	const n = Math.max(1, Math.min(count, pages.length));
	const groups = Array.from({ length: n }, () => ({ pages: /** @type {string[]} */ ([]), weight: 0 }));
	const sized = pages.map((p) => ({ p, w: size(p) })).sort((a, b) => b.w - a.w || (a.p < b.p ? -1 : 1));
	for (const { p, w } of sized) {
		const g = groups.reduce((min, x) => (x.weight < min.weight ? x : min));
		g.pages.push(p);
		g.weight += w;
	}
	return groups.map((g) => g.pages.sort());
}

/** @param {string} why */
const failed = (why) => /** @type {RunResult} */ ({ code: 2, stdout: JSON.stringify({ pages: [], errors: [why] }), stderr: why, timedOut: false });

/**
 * cssdiff layout over `pages` of one viewport: pages unchanged since a run with the same tool and arguments reuse
 * that run's result; the rest are checked in shards run in parallel. Returns one merged cssdiff result.
 * @param {{
 *   bin: string, tool: string, stage: string, out: string, pages: string[], args: string[], key: unknown,
 *   failOn: string[], requireCoverage?: number, jobs?: number, shards?: number, timeout: number, widths: number, cwd: string,
 *   env: NodeJS.ProcessEnv, pool: Pool, cache: boolean, partial: boolean,
 * }} o `cache: false` checks every page and still records the results for the next run; each call may take `timeout`
 * plus MS_PER_CHECK per page and width it checks
 * @returns {Promise<{ r: RunResult, cached: number, checked: number, timeout: number }>}
 */
export async function layout(o) {
	const cacheFile = join(cacheDir(o.out, o.tool), `${o.stage.replace(/\W/g, '-')}.json`);
	const key = sha(stable({ v: CACHE_VERSION, tool: o.tool, args: o.args, jobs: o.jobs ?? null, key: o.key }));
	const prev = o.cache ? readJson(cacheFile) : null;
	/** @type {Record<string, { hash: string, result: any }>} */
	const known = prev?.key === key && prev.pages && typeof prev.pages === 'object' ? prev.pages : {};
	/** @type {Map<string, string>} */
	const hashes = new Map(o.pages.map((p) => [p, hashFile(join(o.out, p))]));
	/** @type {Map<string, any>} */
	const results = new Map();
	/** @type {string[]} */
	const todo = [];
	for (const p of o.pages) {
		const hit = known[p];
		if (hit && hit.hash === hashes.get(p)) results.set(p, hit.result);
		else todo.push(p);
	}
	const cached = results.size;
	let viewports = prev?.viewports;
	let timeout = o.timeout;
	if (todo.length) {
		const work = join(o.out, '.cssdiff-work', o.stage.replace(/\W/g, '-'));
		const groups = shard(todo, o.shards ?? defaultParallelism() * 2, (p) => statSync(join(o.out, p)).size);
		try {
			const runs = await Promise.all(
				groups.map((pages, i) =>
					o.pool(async () => {
						const dir = join(work, String(i));
						linkSite(o.out, dir, pages);
						const vp = pages[0].split('/')[0];
						const args = ['layout', '--json', ...(o.jobs ? ['--jobs', String(o.jobs)] : []), ...o.args, join(dir, vp)];
						const limit = o.timeout + pages.length * o.widths * MS_PER_CHECK;
						timeout = Math.max(timeout, limit);
						return { pages, r: await run(o.bin, args, { cwd: o.cwd, timeout: limit, env: o.env }) };
					})
				)
			);
			for (const [i, { pages, r }] of runs.entries()) {
				const where = groups.length > 1 ? `shard ${i + 1} of ${groups.length}: ` : '';
				if (r.timedOut || r.spawnError) return { r, cached, checked: 0, timeout };
				let json;
				try {
					json = JSON.parse(r.stdout);
				} catch {
					return { r: { ...r, stderr: `${where}${r.stderr}` }, cached, checked: 0, timeout };
				}
				if (r.code === 2 || (json.errors ?? []).length) return { r: { ...r, stderr: `${where}${r.stderr}` }, cached, checked: 0, timeout };
				const got = /** @type {any[]} */ (json.pages ?? []);
				if (got.length !== pages.length) return { r: failed(`${where}cssdiff checked ${got.length} of ${pages.length} pages`), cached, checked: 0, timeout };
				const vp = pages[0].split('/')[0];
				const expected = layoutCode(got, o.failOn, o.requireCoverage);
				if (r.code !== expected) return { r: failed(`${where}cssdiff exited ${r.code} but its findings mean exit ${expected}`), cached, checked: 0, timeout };
				for (const page of got) {
					const p = `${vp}/${page.page}`;
					if (!hashes.has(p)) return { r: failed(`${where}cssdiff reported a page it was not given: ${page.page}`), cached, checked: 0, timeout };
					results.set(p, page);
				}
				viewports = json.viewports;
			}
		} finally {
			rmSync(work, { recursive: true, force: true });
		}
	}
	const missing = o.pages.filter((p) => !results.has(p));
	if (missing.length) return { r: failed(`no result for ${missing.length} pages, first ${missing[0]}`), cached, checked: todo.length, timeout };
	/** @type {Record<string, { hash: string, result: any }>} */
	const store = o.partial ? { ...known } : {};
	for (const p of o.pages) store[p] = { hash: /** @type {string} */ (hashes.get(p)), result: results.get(p) };
	writeJson(cacheFile, { key, viewports, pages: store });
	const merged = o.pages.map((p) => results.get(p));
	return {
		r: { code: layoutCode(merged, o.failOn, o.requireCoverage), stdout: JSON.stringify({ viewports, pages: merged, errors: [] }), stderr: '', timedOut: false },
		cached,
		checked: todo.length,
		timeout
	};
}

/**
 * cssdiff tokens over `pages` (phone and desktop) as one site: near-duplicates compare every page, so a change to any
 * page re-runs all of them; an unchanged set reuses the last result. tokens lays a page out at its own viewports, so
 * byte-identical pages (an entry's phone and desktop render) give the same values and are checked once.
 * @param {{
 *   bin: string, tool: string, out: string, pages: string[], args: string[], key: unknown, timeout: number, cwd: string,
 *   env: NodeJS.ProcessEnv, cache: boolean, partial?: boolean,
 * }} o
 * @returns {Promise<{ r: RunResult, cached: boolean, timeout: number, distinct: number }>}
 */
export async function tokens(o) {
	const hashes = o.pages.map((p) => [p, hashFile(join(o.out, p))]);
	const seen = new Set();
	const distinct = hashes.filter(([, h]) => !seen.has(h) && seen.add(h)).map(([p]) => p);
	const timeout = o.timeout + distinct.length * MS_PER_CHECK;
	const cacheFile = join(cacheDir(o.out, o.tool), o.partial ? 'tokens-entries.json' : 'tokens.json');
	const key = sha(stable({ v: CACHE_VERSION, allow: DATA_ATTRIBUTE, tool: o.tool, args: o.args, key: o.key, pages: hashes, distinct: true }));
	const prev = o.cache ? readJson(cacheFile) : null;
	if (prev?.key === key && (prev.code === 0 || prev.code === 1)) {
		return { r: { code: prev.code, stdout: JSON.stringify(prev.json), stderr: '', timedOut: false }, cached: true, timeout, distinct: distinct.length };
	}
	const dir = join(o.out, '.cssdiff-work', 'tokens');
	try {
		linkSite(o.out, dir, distinct);
		for (const p of distinct) {
			const file = join(dir, p);
			const html = readFileSync(file, 'utf8');
			if (!html.includes(DATA_ATTRIBUTE)) continue;
			const allowed = allowData(html).html;
			if (allowed === html) continue;
			rmSync(file);
			writeFileSync(file, allowed);
		}
		const r = await run(o.bin, ['tokens', '--json', ...o.args, dir], { cwd: o.cwd, timeout, env: o.env });
		if (r.code === 0 || r.code === 1) {
			let json = null;
			try {
				json = JSON.parse(r.stdout);
			} catch {}
			if (json && !(json.errors ?? []).length) {
				const { categories: _, ...kept } = json;
				writeJson(cacheFile, { key, code: r.code, json: kept });
			}
		}
		return { r, cached: false, timeout, distinct: distinct.length };
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
