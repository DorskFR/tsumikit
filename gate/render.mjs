import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseWidths } from './baseline.mjs';
import { describe, elements, parse, querySelectorAll, textContent } from './html.mjs';
import { lockOut } from './lock.mjs';
import { menuColumns } from './menu-columns.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const THEME_STORE = ['../src/lib/stores/theme.svelte.ts', '../dist/stores/theme.svelte.js'].map((f) => resolve(HERE, f)).find((f) => existsSync(f));
export const VIEWPORTS = /** @type {const} */ (['phone', 'desktop']);
export const DEFAULT_NOW = '2026-01-01T00:00:00.000Z';
export const BUSY = [
	'[aria-busy="true"]',
	'[role="progressbar"]:not([aria-valuenow])',
	'[data-tsu="Spinner"]',
	'[data-tsu="Skeleton"]',
	'.spinner',
	'.skeleton'
];
const MEDIA = new Set(['img', 'svg', 'video', 'audio', 'canvas', 'input', 'select', 'textarea', 'iframe', 'object', 'picture']);
const ASSET_ATTRS = {
	img: ['src', 'srcset'],
	source: ['src', 'srcset'],
	video: ['src', 'poster'],
	audio: ['src'],
	track: ['src'],
	embed: ['src'],
	iframe: ['src'],
	object: ['data'],
	image: ['href', 'xlink:href'],
	use: ['href', 'xlink:href'],
	input: ['src']
};
const CSS_MODULE = /\.(css|scss|sass|less|styl|stylus|pcss|postcss)(?:$|\?)|[?&]lang\.css(?:$|&)/;
const MODE_RULE = /\[\s*data-mode\b/;
const NOT_STYLE = /[?&](inline|url|raw)(?:$|&|=)/;

/**
 * @typedef {string | { selector: string, count?: number, min?: number, max?: number }} Expectation
 * @typedef {{
 *   id: string,
 *   view: string,
 *   fixture?: string,
 *   props?: Record<string, unknown>,
 *   context?: Record<string, unknown>,
 *   themes?: string[],
 *   viewports?: ('phone' | 'desktop')[],
 *   widths?: string | { phone?: string, desktop?: string },
 *   state?: string,
 *   expect?: Expectation[],
 *   title?: string,
 *   now?: string,
 *   skip?: string,
 *   openDialogs?: boolean,
 *   openPopovers?: boolean,
 *   wrapper?: string,
 *   wrapperProps?: Record<string, unknown>,
 * }} Entry
 * @typedef {{
 *   entries: Entry[],
 *   vite?: string,
 *   root?: string,
 *   css?: string[],
 *   themes?: string[],
 *   themeAttribute?: string,
 *   modes?: Record<string, 'light' | 'dark'>,
 *   baseTheme?: string,
 *   lang?: string,
 *   head?: string,
 *   busy?: string[],
 *   out?: string,
 * }} Manifest
 * @typedef {{ entry: string, message: string }} RenderError
 * @typedef {{
 *   id: string, status: 'rendered' | 'cached' | 'skipped' | 'failed', state: string, themes: string[],
 *   viewports: string[], pages: string[], widths?: { phone?: string, desktop?: string }, reason?: string
 * }} EntryReport
 * @typedef {{
 *   out: string, pages: { phone: string[], desktop: string[] }, entries: EntryReport[], errors: RenderError[],
 *   rendered: number, cached: number, skipped: number, inputs: { tool: string | null, files: Record<string, string> }
 * }} RenderReport
 */

/** @param {string | Buffer} data */
const sha = (data) => createHash('sha256').update(data).digest('hex');

/** @param {unknown} value @returns {string} */
function stable(value) {
	if (typeof value === 'function') return `fn:${value.toString()}`;
	if (value instanceof Map) return stable(Object.fromEntries(value));
	if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
	if (value && typeof value === 'object') {
		return `{${Object.keys(value)
			.sort()
			.map((k) => `${JSON.stringify(k)}:${stable(/** @type {Record<string, unknown>} */ (value)[k])}`)
			.join(',')}}`;
	}
	return JSON.stringify(value) ?? 'undefined';
}

/** @param {string} file */
export async function loadManifest(file) {
	const path = resolve(file);
	if (!existsSync(path)) throw new Error(`no manifest at ${file}`);
	const raw = path.endsWith('.json')
		? JSON.parse(readFileSync(path, 'utf8'))
		: (await import(`${pathToFileURL(path).href}?t=${statSync(path).mtimeMs}`)).default;
	/** @type {Manifest} */
	const manifest = Array.isArray(raw) ? { entries: raw } : raw;
	if (!manifest || !Array.isArray(manifest.entries)) throw new Error(`${file} must export an array of entries or { entries: [...] }`);
	return { manifest, dir: dirname(path), file: path };
}

/**
 * @param {Manifest} manifest
 * @param {string} dir
 * @param {string[] | undefined} themes
 * @returns {RenderError[]}
 */
function validate(manifest, dir, themes) {
	/** @type {RenderError[]} */
	const errors = [];
	if (manifest.entries.length === 0) errors.push({ entry: '*', message: 'the manifest has no entries: nothing would be checked' });
	const ids = new Set();
	for (const [i, e] of manifest.entries.entries()) {
		const id = e?.id ?? `#${i}`;
		const bad = (/** @type {string} */ message) => errors.push({ entry: id, message });
		if (!e?.id || !/^[a-z0-9][a-z0-9._-]*$/i.test(e.id)) bad('"id" must be letters, digits, ".", "_" or "-"');
		if (ids.has(e?.id)) bad('"id" is used twice');
		ids.add(e?.id);
		if (!e?.view) bad('"view" is missing');
		else if (!existsSync(resolve(dir, e.view))) bad(`view ${e.view} does not exist`);
		if (e?.fixture && !existsSync(resolve(dir, e.fixture))) bad(`fixture ${e.fixture} does not exist`);
		if (e?.wrapper && !existsSync(resolve(dir, e.wrapper))) bad(`wrapper ${e.wrapper} does not exist`);
		for (const v of e?.viewports ?? []) if (!VIEWPORTS.includes(v)) bad(`unknown viewport "${v}" (phone or desktop)`);
		if (e?.viewports && e.viewports.length === 0) bad('"viewports" is empty');
		if (e?.widths !== undefined) {
			const w = e.widths;
			if (typeof w !== 'string' && (!w || typeof w !== 'object' || Array.isArray(w))) bad('"widths" must be a list (360,390), a range (320..1440:8), or { phone, desktop } of them');
			else {
				for (const [vp, spec] of typeof w === 'string' ? [['', w]] : Object.entries(w)) {
					if (vp && !VIEWPORTS.includes(/** @type {any} */ (vp))) bad(`"widths" has an unknown viewport "${vp}" (phone or desktop)`);
					else if (typeof spec !== 'string' || !parseWidths(spec)?.size) bad(`"widths" ${JSON.stringify(spec)} is not a list (360,390) or a range (320..1440:8)`);
				}
			}
		}
		const t = e?.themes ?? themes ?? manifest.themes;
		if (t && t.length === 0) bad('"themes" is empty');
		for (const theme of t ?? []) if (!/^[a-z0-9_-]+$/i.test(theme)) bad(`theme "${theme}" must be letters, digits, "_" or "-"`);
	}
	for (const css of manifest.css ?? []) if (!existsSync(resolve(dir, css))) errors.push({ entry: '*', message: `global CSS ${css} does not exist` });
	for (const [id, mode] of Object.entries(manifest.modes ?? {}))
		if (mode !== 'light' && mode !== 'dark') errors.push({ entry: '*', message: `"modes" gives theme "${id}" the mode ${JSON.stringify(mode)} (light or dark)` });
	return errors;
}

/**
 * An entry's own widths per viewport: a string applies to each of its viewports.
 * @param {NonNullable<Entry['widths']>} widths
 * @param {readonly string[]} viewports
 * @returns {{ phone?: string, desktop?: string }}
 */
export function entryWidths(widths, viewports) {
	/** @type {{ phone?: string, desktop?: string }} */
	const out = {};
	for (const vp of /** @type {const} */ (['phone', 'desktop'])) {
		if (!viewports.includes(vp)) continue;
		const spec = typeof widths === 'string' ? widths : widths[vp];
		if (spec) out[vp] = spec;
	}
	return out;
}

/** @param {string} seed */
function seededRandom(seed) {
	let a = parseInt(sha(seed).slice(0, 8), 16);
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Pins the clock and Math.random so a render is a pure function of its inputs.
 * @param {string} id
 * @param {string} now
 */
function freeze(id, now) {
	const RealDate = globalThis.Date;
	const realRandom = Math.random;
	const t = RealDate.parse(now);
	if (Number.isNaN(t)) throw new Error(`"now" ${now} is not a date`);
	class FixedDate extends RealDate {
		/** @param {any[]} args */
		constructor(...args) {
			if (args.length === 0) super(t);
			// @ts-ignore
			else super(...args);
		}
		static now() {
			return t;
		}
	}
	globalThis.Date = /** @type {DateConstructor} */ (FixedDate);
	Math.random = seededRandom(id);
	return () => {
		globalThis.Date = RealDate;
		Math.random = realRandom;
	};
}

/** @param {string} url */
const isRemote = (url) => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url) && !/^(?:data|blob|about|javascript|mailto|tel):/i.test(url);

/** @param {string} url */
const isInert = (url) => url === '' || url.startsWith('#') || /^(?:data|about|javascript|mailto|tel):/i.test(url);

/**
 * @param {string} srcset
 * @returns {string[]}
 */
const srcsetUrls = (srcset) =>
	srcset
		.split(',')
		.map((part) => part.trim().split(/\s+/)[0])
		.filter(Boolean);

class Assets {
	/** @param {string} root @param {string | false} publicDir @param {Map<string, string>} memo */
	constructor(root, publicDir, memo) {
		this.root = root;
		this.publicDir = publicDir;
		this.memo = memo;
		/** @type {Map<string, Buffer>} */
		this.files = new Map();
		/** @type {Map<string, string>} */
		this.byPath = new Map();
	}

	/**
	 * @param {string} url
	 * @param {string | null} base directory a relative URL is resolved from
	 * @returns {{ name: string, file: string } | { error: string } | null}
	 */
	resolve(url, base) {
		if (isInert(url)) return null;
		if (isRemote(url)) return { error: `remote URL ${url} cannot be read offline; serve it locally` };
		let path = url.replace(/[?#].*$/, '');
		try {
			path = decodeURIComponent(path);
		} catch {}
		/** @type {string[]} */
		const candidates = [];
		if (path.startsWith('/@fs/')) candidates.push(resolve(path.slice(4)));
		else if (path.startsWith('/')) {
			candidates.push(join(this.root, path));
			if (this.publicDir) candidates.push(join(this.publicDir, path));
		} else {
			if (base) candidates.push(resolve(base, path));
			if (this.publicDir) candidates.push(join(this.publicDir, path));
		}
		const file = candidates.find((c) => existsSync(c) && statSync(c).isFile());
		if (!file) return { error: `${url} does not resolve to a file` };
		let name = this.byPath.get(file);
		if (!name) {
			const data = readFileSync(file);
			const hash = sha(data);
			if (!this.memo.has(file)) this.memo.set(file, hash);
			name = `${hash.slice(0, 16)}${extname(file).toLowerCase()}`;
			this.files.set(name, data);
			this.byPath.set(file, name);
		}
		return { name, file };
	}

	/**
	 * Rewrites every url() to a local copy and fails on any CSS import Vite left in place; returns the file name in assets/.
	 * @param {string} css
	 * @param {string} from source the CSS came from, for messages and relative URLs
	 * @param {(message: string) => void} fail
	 * @param {Set<string>} deps
	 */
	css(css, from, fail, deps) {
		const base = isAbsolute(from) ? dirname(from) : null;
		const out = css
			.replace(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1/g, (m, _q, url) => {
				fail(`${rel(this.root, from)}: @import ${url} was not inlined by Vite`);
				return m;
			})
			.replace(/url\(\s*(['"]?)([^'")]*?)\1\s*\)/g, (m, _q, url) => {
				const r = this.resolve(url.trim(), base);
				if (!r) return m;
				if ('error' in r) {
					fail(`${rel(this.root, from)}: url(${url}): ${r.error}`);
					return m;
				}
				deps.add(r.file);
				return `url("./${r.name}")`;
			});
		const name = `${sha(out).slice(0, 16)}.css`;
		this.files.set(name, Buffer.from(out));
		return name;
	}
}

/** @param {string} root @param {string} file */
const rel = (root, file) => (isAbsolute(file) ? relative(root, file).split(sep).join('/') : file);

/**
 * @param {string} html
 * @param {Assets} assets
 * @param {(message: string) => void} fail
 * @param {Set<string>} deps
 */
function rewriteHtmlAssets(html, assets, fail, deps) {
	const tree = parse(html);
	/** @type {Map<string, string>} */
	const swaps = new Map();
	/** @param {string} url */
	const map = (url) => {
		const r = assets.resolve(url, null);
		if (!r) return url;
		if ('error' in r) {
			fail(r.error);
			return url;
		}
		deps.add(r.file);
		return `assets/${r.name}`;
	};
	for (const el of elements(tree)) {
		const names = [...(ASSET_ATTRS[/** @type {keyof typeof ASSET_ATTRS} */ (el.tag)] ?? [])];
		if (el.tag === 'link' && /\b(stylesheet|preload|icon|apple-touch-icon)\b/i.test(el.attrs.get('rel') ?? '')) names.push('href');
		for (const name of names) {
			const raw = el.raw.get(name);
			const value = el.attrs.get(name);
			if (raw === undefined || value === undefined) continue;
			if (el.tag === 'use' && value.startsWith('#')) continue;
			const next = name === 'srcset' ? srcsetUrls(value).reduce((acc, u) => acc.replace(u, map(u)), value) : map(value);
			if (next !== value) swaps.set(`${name}="${raw}"`, `${name}="${next.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
		}
		const style = el.raw.get('style');
		if (style && /url\(/i.test(style)) {
			const next = style.replace(/url\(\s*(&quot;|['"]?)(.*?)\1\s*\)/g, (m, _q, url) => {
				const mapped = map(url.replace(/&amp;/g, '&'));
				return mapped === url ? m : `url(${mapped})`;
			});
			if (next !== style) swaps.set(`style="${style}"`, `style="${next}"`);
		}
	}
	let out = html;
	for (const [from, to] of swaps) out = out.split(from).join(to);
	return out;
}

/**
 * @param {string} body
 * @param {Entry} entry
 * @param {string[]} busy
 * @returns {string[]}
 */
export function checkMarkup(body, entry, busy) {
	const problems = [];
	const tree = parse(body);
	const all = [...elements(tree)];
	const text = textContent(tree).trim();
	if (all.length === 0) problems.push('empty render: the view produced no elements');
	else if (!text && !all.some((el) => MEDIA.has(el.tag))) problems.push('empty render: the view produced no text and no media');
	if ((entry.state ?? 'loaded') === 'loaded' && busy.length) {
		const found = querySelectorAll(tree, busy.join(', '));
		if (found.length) {
			problems.push(
				`busy in a loaded state: ${found
					.slice(0, 3)
					.map(describe)
					.join(', ')}${found.length > 3 ? ` and ${found.length - 3} more` : ''} (set "state" to the loading state this entry shows, or fix the fixture)`
			);
		}
	}
	problems.push(...menuColumns(tree));
	for (const ex of entry.expect ?? []) {
		const spec = typeof ex === 'string' ? { selector: ex } : ex;
		let n;
		try {
			n = querySelectorAll(tree, spec.selector).length;
		} catch (e) {
			problems.push(`expect "${spec.selector}": ${/** @type {Error} */ (e).message}`);
			continue;
		}
		const min = spec.count ?? spec.min ?? 1;
		const max = spec.count ?? spec.max ?? Infinity;
		if (n < min || n > max) {
			const want = spec.count !== undefined ? `exactly ${spec.count}` : max === Infinity ? `at least ${min}` : `${min} to ${max}`;
			problems.push(`expected ${want} "${spec.selector}", found ${n}`);
		}
	}
	return problems;
}

/**
 * @param {string} css
 * @param {string} attribute
 * @param {string} theme
 */
export function themeStyled(css, attribute, theme) {
	if (attribute === 'class') return new RegExp(`\\.${theme}(?![\\w-])`).test(css);
	return new RegExp(`\\[\\s*${attribute}\\s*[~|]?=\\s*["']?${theme}["']?\\s*(?:\\s[is]\\s*)?\\]`).test(css);
}

export const MODAL_ATTRIBUTE = 'data-tsu-modal';

/** Opens the closed dialogs the way `showModal()` does, marked so the checks treat the page behind them as inert. @param {string} html */
const openDialogs = (html) => html.replace(/<dialog\b(?![^>]*\sopen[\s=>])/g, `<dialog open ${MODAL_ATTRIBUTE}`);

/** Shows the popovers marked `data-open`, as `showPopover()` would: a static page has no top layer, so the `popover` attribute goes. @param {string} html */
const openPopovers = (html) =>
	html.replace(/<[a-z][\w-]*\s[^>]*\bpopover(?:="[^"]*")?[^>]*>/g, (tag) =>
		/\sdata-open(?:[\s=>])/.test(tag) ? tag.replace(/\spopover(?:="[^"]*")?(?=[\s>])/, ` ${MODAL_ATTRIBUTE}`) : tag
	);

/** @param {string} html */
const stripMarkers = (html) => html.replace(/<!--(?:\[-?\d*|\]|)-->/g, '');

/** @param {string} html */
const stripScripts = (html) => html.replace(/<script\b[\s\S]*?<\/script>/gi, '');

/** @param {string} s */
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * @param {{ lang: string, themeAttribute: string, theme: string, mode: string | undefined, title: string, head: string, css: string[], svelteHead: string, body: string }} p
 */
function page(p) {
	return `<!doctype html>
<html lang="${escapeHtml(p.lang)}" ${p.themeAttribute}="${escapeHtml(p.theme)}"${p.mode ? ` data-mode="${escapeHtml(p.mode)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(p.title)}</title>
${p.css.map((c) => `<link rel="stylesheet" href="assets/${c}">`).join('\n')}
${p.head}${p.svelteHead}
</head>
<body>
${p.body}
</body>
</html>
`;
}

/**
 * @param {string} name
 * @param {string} from
 */
function packageVersion(name, from) {
	try {
		let dir = dirname(createRequire(join(from, 'package.json')).resolve(name));
		while (!existsSync(join(dir, 'package.json')) || JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name !== name) {
			const up = dirname(dir);
			if (up === dir) return 'unknown';
			dir = up;
		}
		return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
	} catch {
		return 'missing';
	}
}

/**
 * @param {string} file
 * @param {Map<string, string>} memo
 */
function hashFile(file, memo) {
	let h = memo.get(file);
	if (h === undefined) {
		h = existsSync(file) ? sha(readFileSync(file)) : 'missing';
		memo.set(file, h);
	}
	return h;
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
function listFiles(dir) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? listFiles(join(dir, d.name)) : [join(dir, d.name)]));
}

/**
 * A Vite SSR server that never watches files: a change on disk during a render must not re-evaluate modules, or
 * components loaded afterwards get another Svelte runtime than the one rendering them. `seen` gets each file's
 * hash before Vite first reads it, so a cache entry never claims content newer than the pages were built from.
 * @param {string} root
 * @param {string | undefined} configFile
 * @param {string} cacheDir
 * @param {Map<string, string>} [seen]
 */
export async function createRenderServer(root, configFile, cacheDir, seen = new Map()) {
	const { createServer } = await import(pathToFileURL(createRequire(join(root, 'package.json')).resolve('vite')).href);
	return createServer({
		root,
		configFile,
		cacheDir,
		mode: 'production',
		logLevel: 'error',
		clearScreen: false,
		appType: 'custom',
		server: { middlewareMode: true, hmr: false, ws: false, watch: null },
		plugins: [
			{
				name: 'tsumikit-render:no-watch',
				enforce: 'post',
				configEnvironment(/** @type {string} */ name) {
					if (name === 'client') return { optimizeDeps: { noDiscovery: true } };
				},
				configResolved(/** @type {{ server: { watch: unknown } }} */ config) {
					config.server.watch = null;
				}
			},
			{
				name: 'tsumikit-render:inputs',
				enforce: 'pre',
				load(/** @type {string} */ id) {
					const file = id.replace(/[?#].*$/, '');
					if (isAbsolute(file) && !seen.has(file)) hashFile(file, seen);
					return null;
				}
			}
		]
	});
}

/**
 * @param {{
 *   manifest: string,
 *   root?: string,
 *   out?: string,
 *   themes?: string[],
 *   cache?: boolean,
 *   only?: (id: string) => boolean,
 *   log?: (line: string) => void,
 *   lock?: { timeout: number, onWait?: (holder: { pid: number, since: string }) => void },
 * }} options
 * @returns {Promise<RenderReport>}
 */
export async function renderSite(options) {
	if (!options.lock) return renderUnlocked(options);
	const { manifest, dir } = await loadManifest(options.manifest);
	const { root, out } = outDir(options, manifest, dir);
	if (unsafeOut(root, out)) return renderUnlocked(options);
	const release = await lockOut(out, options.lock);
	try {
		return await renderUnlocked(options);
	} finally {
		release();
	}
}

/** @param {{ root?: string, out?: string }} options @param {Manifest} manifest @param {string} dir */
function outDir(options, manifest, dir) {
	const root = resolve(
		options.root ?? (manifest.root ? resolve(dir, manifest.root) : manifest.vite ? dirname(resolve(dir, manifest.vite)) : process.cwd())
	);
	return { root, out: options.out ? resolve(options.out) : manifest.out ? resolve(dir, manifest.out) : resolve(root, '.tsumikit/render') };
}

/** @param {string} root @param {string} out */
const unsafeOut = (root, out) => out === root || root.startsWith(out + sep) || ['src', 'node_modules', '.git'].includes(relative(root, out).split(sep)[0]);

/** @param {Parameters<typeof renderSite>[0]} options */
async function renderUnlocked(options) {
	const { manifest, dir, file: manifestFile } = await loadManifest(options.manifest);
	const { root, out } = outDir(options, manifest, dir);
	const themes = options.themes ?? manifest.themes ?? ['light', 'dark'];
	const themeAttribute = manifest.themeAttribute ?? 'data-theme';
	const busy = [...BUSY, ...(manifest.busy ?? [])];
	const log = options.log ?? (() => {});
	/** @type {RenderReport} */
	const report = {
		out,
		pages: { phone: [], desktop: [] },
		entries: [],
		errors: [],
		rendered: 0,
		cached: 0,
		skipped: 0,
		inputs: { tool: null, files: { [manifestFile]: sha(readFileSync(manifestFile)) } }
	};

	const invalid = validate(manifest, dir, options.themes);
	if (invalid.length) {
		report.errors.push(...invalid);
		return report;
	}
	if (unsafeOut(root, out)) {
		report.errors.push({ entry: '*', message: `refusing to write into ${out}: pick a dedicated output directory` });
		return report;
	}

	const viteConfig = manifest.vite ? resolve(dir, manifest.vite) : undefined;
	if (viteConfig && !existsSync(viteConfig)) {
		report.errors.push({ entry: '*', message: `vite config ${manifest.vite} does not exist` });
		return report;
	}
	const memo = new Map();
	const toolKey = sha(
		stable({
			harness: readdirSync(HERE)
				.filter((f) => f.endsWith('.mjs'))
				.sort()
				.map((f) => sha(readFileSync(join(HERE, f)))),
			svelte: packageVersion('svelte', root),
			vite: packageVersion('vite', root),
			node: process.versions.node.split('.')[0],
			vite_config: viteConfig ? hashFile(viteConfig, memo) : null,
			css: manifest.css ?? [],
			themeAttribute,
			modes: manifest.modes ?? {},
			baseTheme: manifest.baseTheme ?? null,
			lang: manifest.lang ?? 'en',
			head: manifest.head ?? '',
			busy
		})
	);

	report.inputs.tool = toolKey;
	if (viteConfig) report.inputs.files[viteConfig] = hashFile(viteConfig, memo);
	const cacheFile = join(out, 'cache.json');
	/** @type {{ tool: string, entries: Record<string, { key: string, deps: Record<string, string>, files: Record<string, string>, assets: string[] }> }} */
	let cache = { tool: toolKey, entries: {} };
	if (options.cache !== false && existsSync(cacheFile)) {
		try {
			const prev = JSON.parse(readFileSync(cacheFile, 'utf8'));
			if (prev.tool === toolKey) cache = prev;
		} catch {}
	}

	const allPlans = manifest.entries.map((entry) => {
		const entryThemes = entry.themes ?? themes;
		const viewports = entry.viewports ?? [...VIEWPORTS];
		const key = sha(stable({ entry, themes: entryThemes, viewports, now: entry.now ?? DEFAULT_NOW }));
		const pages = viewports.flatMap((vp) => entryThemes.map((t) => `${vp}/${entry.id}.${t}.html`));
		return { entry, themes: entryThemes, viewports, key, pages };
	});
	const only = options.only;
	const plans = only ? allPlans.filter((p) => only(p.entry.id)) : allPlans;
	if (only && plans.length === 0) {
		report.errors.push({ entry: '*', message: 'no manifest entry matches the entry filter' });
		return report;
	}

	/** @param {typeof plans[number]} plan */
	const fresh = (plan) => {
		const hit = cache.entries[plan.entry.id];
		if (!hit || hit.key !== plan.key) return false;
		for (const [f, h] of Object.entries(hit.deps)) if (hashFile(resolve(root, f), memo) !== h) return false;
		for (const [f, h] of Object.entries(hit.files)) if (hashFile(join(out, f), memo) !== h) return false;
		return true;
	};

	const todo = plans.filter((p) => !p.entry.skip && !(options.cache !== false && fresh(p)));
	/** @type {typeof cache.entries} */
	const nextCache = {};
	/** @type {Map<string, Buffer>} */
	const assetFiles = new Map();

	for (const plan of plans) {
		if (plan.entry.skip || todo.includes(plan)) continue;
		const hit = cache.entries[plan.entry.id];
		nextCache[plan.entry.id] = hit;
		for (const a of hit.assets) {
			const data = ['phone', 'desktop'].map((vp) => join(out, vp, 'assets', a)).find((f) => existsSync(f));
			if (data) assetFiles.set(a, readFileSync(data));
		}
	}

	/** @type {Map<string, { status: EntryReport['status'], reason?: string }>} */
	const outcome = new Map();
	if (todo.length) {
		const prevEnv = process.env.NODE_ENV;
		process.env.NODE_ENV ??= 'production';
		const cacheDir = mkdtempSync(join(tmpdir(), 'tsumikit-render-vite-'));
		const server = await createRenderServer(root, viteConfig, cacheDir, memo).catch((/** @type {unknown} */ e) => {
			rmSync(cacheDir, { recursive: true, force: true });
			throw e;
		});
		try {
			const env = server.environments.ssr;
			const publicDir = server.config.publicDir || false;
			const assets = new Assets(root, publicDir, memo);
			/** @param {string} file */
			const load = (file) => server.ssrLoadModule(file);

			/**
			 * @param {Iterable<any>} starts
			 * @param {Set<string>} deps
			 * @param {any[] | null} css
			 */
			const walk = (starts, deps, css) => {
				const seen = new Set();
				/** @param {any} node */
				const visit = (node) => {
					if (!node || seen.has(node)) return;
					seen.add(node);
					if (node.file && !node.file.startsWith(cacheDir + sep) && existsSync(node.file)) deps.add(node.file);
					for (const dep of node.importedModules) {
						if (css && CSS_MODULE.test(dep.url) && !NOT_STYLE.test(dep.url) && !css.includes(dep)) css.push(dep);
						visit(dep);
					}
				};
				for (const s of starts) visit(s);
			};
			/** @param {string} file */
			const nodes = (file) => [...(env.moduleGraph.getModulesByFile(file) ?? [])];

			/** @type {string[]} */
			const globalCss = [];
			const globalDeps = new Set();
			/** @type {string[]} */
			const globalErrors = [];
			for (const css of manifest.css ?? []) {
				const abs = resolve(dir, css);
				try {
					const mod = await server.ssrLoadModule(`${abs}?inline`);
					globalCss.push(assets.css(String(mod.default), abs, (m) => globalErrors.push(m), globalDeps));
					globalDeps.add(abs);
					walk(nodes(abs), globalDeps, null);
				} catch (e) {
					globalErrors.push(`${css}: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
				}
			}
			for (const m of globalErrors) report.errors.push({ entry: '*', message: m });
			/** @type {{ theme?: { all: { id: string, mode: string }[] } } | null} */
			let store = null;
			let storeError = '';
			if (THEME_STORE) {
				try {
					store = await load(THEME_STORE);
					globalDeps.add(THEME_STORE);
				} catch (e) {
					storeError = `; the theme registry did not load: ${/** @type {Error} */ (e).message.split('\n')[0]}`;
				}
			}
			/** @param {string} id */
			const modeOf = (id) => manifest.modes?.[id] ?? store?.theme?.all.find((t) => t.id === id)?.mode;
			for (const d of globalDeps) hashFile(d, memo);

			/** @type {Map<string, string>} */
			const cssCache = new Map();
			for (const plan of todo) {
				const { entry } = plan;
				/** @type {string[]} */
				/** @type {string[]} */
				const problems = [];
				const fail = (/** @type {string} */ m) => problems.push(m);
				const deps = new Set(globalDeps);
				const viewFile = resolve(dir, entry.view);
				const fixtureFile = entry.fixture ? resolve(dir, entry.fixture) : null;
				const wrapperFile = entry.wrapper ? resolve(dir, entry.wrapper) : null;
				let body = '';
				let head = '';
				const restore = freeze(entry.id, entry.now ?? DEFAULT_NOW);
				try {
					let props = {};
					/** @type {Map<unknown, unknown>} */
					let context = new Map();
					if (fixtureFile) {
						const fx = await load(fixtureFile);
						const value = typeof fx.default === 'function' ? await fx.default({ id: entry.id, state: entry.state ?? 'loaded' }) : fx.default;
						props = { ...(value ?? {}) };
						if (fx.context) context = fx.context instanceof Map ? fx.context : new Map(Object.entries(fx.context));
					}
					props = { ...props, ...(entry.props ?? {}) };
					if (entry.context) for (const [k, v] of Object.entries(entry.context)) context.set(k, v);
					const view = await load(viewFile);
					if (!view?.default) throw new Error(`${entry.view} has no default export`);
					const wrapper = wrapperFile ? await load(wrapperFile) : null;
					if (wrapper && !wrapper.default) throw new Error(`${entry.wrapper} has no default export`);
					const { render } = await load('svelte/server');
					const result = wrapper
						? render(wrapper.default, { props: { ...(entry.wrapperProps ?? {}), view: view.default, exports: view, props }, context })
						: render(view.default, { props, context });
					body = stripMarkers(result.body);
					if (entry.openDialogs) body = openDialogs(body);
					if (entry.openPopovers) body = openPopovers(body);
					head = stripScripts(stripMarkers(result.head));
				} catch (e) {
					fail(`render threw: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
				} finally {
					restore();
				}
				/** @type {any[]} */
				const cssNodes = [];
				walk([...(wrapperFile ? nodes(wrapperFile) : []), ...nodes(viewFile), ...(fixtureFile ? nodes(fixtureFile) : [])], deps, cssNodes);
				const parts = [];
				for (const node of cssNodes) {
					let text = cssCache.get(node.url);
					if (text === undefined) {
						try {
							const url = node.url.includes('?') ? node.url.replace('?', '?inline&') : `${node.url}?inline`;
							text = String((await server.ssrLoadModule(url)).default);
						} catch (e) {
							fail(`CSS ${node.url}: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
							text = '';
						}
						cssCache.set(node.url, text);
					}
					if (text) parts.push({ text, from: node.file ?? node.url });
				}
				const entryCss = [...globalCss];
				if (parts.length) {
					const local = new Set();
					const merged = parts
						.map((p) => assets.css(p.text, p.from, (m) => fail(m), local))
						.map((name) => /** @type {Buffer} */ (assets.files.get(name)).toString())
						.join('\n');
					for (const d of local) deps.add(d);
					const name = `${sha(merged).slice(0, 16)}.css`;
					assets.files.set(name, Buffer.from(merged));
					entryCss.push(name);
				}
				if (body || head) {
					body = rewriteHtmlAssets(body, assets, fail, deps);
					head = rewriteHtmlAssets(head, assets, fail, deps);
				}
				if (!problems.some((p) => p.startsWith('render threw'))) problems.push(...checkMarkup(body, entry, busy));
				const allCss = entryCss.map((c) => /** @type {Buffer} */ (assets.files.get(c)).toString()).join('\n');
				for (const theme of plan.themes) {
					if (theme !== manifest.baseTheme && !themeStyled(allCss, themeAttribute, theme)) {
						problems.push(
							`theme "${theme}": no rule in the CSS matches ${themeAttribute === 'class' ? `.${theme}` : `[${themeAttribute}="${theme}"]`}; the page would show the default theme (set "baseTheme" if that is the default)`
						);
					}
					if (!modeOf(theme) && MODE_RULE.test(allCss)) {
						problems.push(
							`theme "${theme}": the CSS keys rules on [data-mode] but the theme has no known mode; register it with theme.register() in a module the entry renders, or set "modes" in the manifest${storeError}`
						);
					}
				}
				if (problems.length || globalErrors.length) {
					for (const message of problems) report.errors.push({ entry: entry.id, message });
					outcome.set(entry.id, { status: 'failed', reason: problems[0] ?? 'the global CSS failed' });
					continue;
				}
				/** @type {Record<string, string>} */
				const files = {};
				for (const theme of plan.themes) {
					const html = page({
						lang: manifest.lang ?? 'en',
						themeAttribute,
						theme,
						mode: modeOf(theme),
						title: entry.title ?? entry.id,
						head: manifest.head ?? '',
						css: entryCss,
						svelteHead: head,
						body
					});
					for (const vp of plan.viewports) {
						const target = join(out, vp, `${entry.id}.${theme}.html`);
						mkdirSync(dirname(target), { recursive: true });
						writeFileSync(target, html);
						files[`${vp}/${entry.id}.${theme}.html`] = sha(html);
					}
				}
				const used = new Set(entryCss);
				for (const c of entryCss) {
					const css = /** @type {Buffer} */ (assets.files.get(c)).toString();
					for (const m of css.matchAll(/url\("\.\/([^"]+)"\)/g)) used.add(m[1]);
				}
				for (const m of `${head}${body}`.matchAll(/assets\/([0-9a-f]{16}\.[\w]+)/g)) used.add(m[1]);
				for (const a of used) assetFiles.set(a, /** @type {Buffer} */ (assets.files.get(a)));
				nextCache[entry.id] = {
					key: plan.key,
					deps: Object.fromEntries(
						[...deps]
							.map((d) => [rel(root, d), hashFile(d, memo)])
							.sort(([a], [b]) => (a < b ? -1 : 1))
					),
					files,
					assets: [...used].sort()
				};
				outcome.set(entry.id, { status: 'rendered' });
				log(`render ${entry.id}`);
			}
		} finally {
			await server.close();
			rmSync(cacheDir, { recursive: true, force: true });
			if (prevEnv === undefined) delete process.env.NODE_ENV;
			else process.env.NODE_ENV = prevEnv;
		}
	}

	const keep = new Set();
	/** @type {typeof cache.entries} */
	const kept = {};
	for (const plan of allPlans) {
		const hit = cache.entries[plan.entry.id];
		if (plans.includes(plan) || !hit) continue;
		kept[plan.entry.id] = hit;
		for (const p of Object.keys(hit.files)) keep.add(p);
		for (const a of hit.assets) for (const vp of plan.viewports) keep.add(`${vp}/assets/${a}`);
	}
	for (const plan of plans) {
		const o = plan.entry.skip
			? { status: /** @type {const} */ ('skipped'), reason: plan.entry.skip }
			: outcome.get(plan.entry.id) ?? { status: /** @type {const} */ ('cached') };
		const ok = o.status === 'rendered' || o.status === 'cached';
		if (ok) {
			kept[plan.entry.id] = nextCache[plan.entry.id];
			for (const [f, h] of Object.entries(nextCache[plan.entry.id].deps)) report.inputs.files[resolve(root, f)] = h;
			for (const p of plan.pages) {
				keep.add(p);
				report.pages[/** @type {'phone' | 'desktop'} */ (p.split('/')[0])].push(p);
			}
			for (const a of nextCache[plan.entry.id].assets) for (const vp of plan.viewports) keep.add(`${vp}/assets/${a}`);
		}
		if (o.status === 'rendered') report.rendered++;
		if (o.status === 'cached') report.cached++;
		if (o.status === 'skipped') report.skipped++;
		report.entries.push({
			id: plan.entry.id,
			status: o.status,
			state: plan.entry.state ?? 'loaded',
			themes: plan.themes,
			viewports: plan.viewports,
			pages: ok ? plan.pages : [],
			...(plan.entry.widths !== undefined ? { widths: entryWidths(plan.entry.widths, plan.viewports) } : {}),
			...('reason' in o && o.reason ? { reason: o.reason } : {})
		});
	}
	for (const vp of VIEWPORTS) {
		for (const a of [...keep].filter((k) => k.startsWith(`${vp}/assets/`))) {
			const name = a.slice(`${vp}/assets/`.length);
			const target = join(out, a);
			const data = assetFiles.get(name);
			if (data && (!existsSync(target) || !readFileSync(target).equals(data))) {
				mkdirSync(dirname(target), { recursive: true });
				writeFileSync(target, data);
			}
		}
		for (const f of listFiles(join(out, vp))) {
			const r = relative(out, f).split(sep).join('/');
			if (!keep.has(r)) rmSync(f);
		}
	}
	if (report.rendered + report.cached === 0 && report.errors.length === 0) {
		report.errors.push({ entry: '*', message: 'no entry rendered: every entry is skipped' });
	}
	mkdirSync(out, { recursive: true });
	writeFileSync(cacheFile, `${JSON.stringify({ tool: toolKey, entries: kept }, null, '\t')}\n`);
	writeFileSync(
		join(out, 'report.json'),
		`${JSON.stringify({ manifest: rel(root, manifestFile), entries: report.entries, errors: report.errors }, null, '\t')}\n`
	);
	return report;
}
