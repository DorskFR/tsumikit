import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { TEXT_FLOOR, contrast, mixOklab, mixSrgb, oklch, palettes } from './theme-contrast.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
/** @param {string} p */
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const tokens = read('src/lib/styles/tokens.css');
const themesCss = read('src/lib/styles/themes.css');
const { palettes: all } = palettes(tokens, themesCss);
const rootDecls = Object.fromEntries(
	[...(tokens.match(/^:root {([^}]*)}/m)?.[1] ?? '').matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])
);

/** @param {Record<string, string>} p @param {string} name @returns {string | null} */
const resolve = (p, name, depth = 0) => {
	if (name === '--md-code-bg') return p['md-code-bg'];
	if (name.startsWith('--c-')) return p[name.slice(4)] ?? null;
	const v = rootDecls[name];
	if (!v || depth > 12) return null;
	const alias = v.match(/^var\((--[a-z0-9-]+)\)$/);
	if (alias) return resolve(p, alias[1], depth + 1);
	const veil = v.match(/^color-mix\(in srgb, var\((--[a-z0-9-]+)\) \d+%, transparent\)$/);
	if (veil) return resolve(p, veil[1], depth + 1);
	const away = v.match(/^color-mix\(in oklab, var\((--[a-z0-9-]+)\) (\d+)%, oklch\(from var\((--[a-z0-9-]+)\) clamp\(0, \(0\.6 - l\) \* 1000, 1\) 0 0\)\)$/);
	if (away) {
		const [fill, ink] = [resolve(p, away[1], depth + 1), resolve(p, away[3], depth + 1)];
		return fill && ink ? mixOklab(fill, oklch(ink)[0] < 0.6 ? '#ffffff' : '#000000', Number(away[2]) / 100) : null;
	}
	const mix = v.match(/^color-mix\(in (srgb|oklab), var\((--[a-z0-9-]+)\) (\d+)%, var\((--[a-z0-9-]+)\)\)$/);
	if (mix) {
		const [a, b] = [resolve(p, mix[2], depth + 1), resolve(p, mix[4], depth + 1)];
		return a && b ? (mix[1] === 'srgb' ? mixSrgb : mixOklab)(a, b, Number(mix[3]) / 100) : null;
	}
	return null;
};

const READING_COLOURS = [
	'--neutral-text',
	'--violet-text',
	'--teal-text',
	'--accent-text',
	'--info-text',
	'--ok-text',
	'--warn-text',
	'--danger-text',
	'--text',
	'--text-muted',
	'--text-faint',
	'--accent',
	'--link',
	'--ok',
	'--warn',
	'--danger',
	'--info',
	'--md-text',
	'--md-strong',
	'--md-heading',
	'--syn-keyword',
	'--syn-string',
	'--syn-number',
	'--syn-comment',
	'--syn-function',
	'--syn-punct',
	'--role-user',
	'--role-assistant',
	'--role-system',
	'--role-tool',
	'--role-mcp'
];

const TEXT_SURFACES = [
	'--bg',
	'--bg-elevated',
	'--bg-elevated-2',
	'--surface',
	'--surface-fill',
	'--surface-fill-2',
	'--control-fill',
	'--overlay-fill',
	'--raised-fill',
	'--btn-fill',
	'--track-fill',
	'--thumb-fill',
	'--bar-fill',
	'--bar-fill-raised'
];

const INKS = {
	'--text-on-accent': ['--accent', '--btn-primary-fill', '--btn-primary-fill-hover'],
	'--text-on-success': ['--ok'],
	'--text-on-danger': ['--danger'],
	'--bg': ['--accent', '--ok', '--info', '--warn', '--danger', '--text'],
	'--md-code': ['--md-code-bg', ...TEXT_SURFACES]
};

const TEXT_FREE_FILLS = [
	'--progress-on-accent',
	'--border',
	'--border-strong',
	'--text-muted',
	'--text-faint',
	'--text',
	'--text-on-accent',
	'--accent-dim',
	'--attention-bg',
	'--scrim',
	'--border-faint',
	'--redact',
	'--skeleton',
	'--dot-active',
	'--dot-stale',
	'--dot-dead',
	'--dot-hibernated',
	'--c-violet',
	'--c-accent',
	'--c-text',
	'--c-surface',
	'--c-bg',
	'--role-user',
	'--role-assistant',
	'--role-system',
	'--role-tool',
	'--role-mcp'
];

/** @param {string} dir @returns {string[]} */
const walk = (dir) =>
	readdirSync(join(ROOT, dir)).flatMap((f) => {
		const p = `${dir}/${f}`;
		return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(svelte|css)$/.test(f) ? [p] : [];
	});
const sources = [...walk('src/lib/components'), ...walk('src/lib/styles')].map((f) => [f, read(f)]);
/** @param {RegExp} re */
const used = (re) => {
	/** @type {Map<string, string>} */
	const out = new Map();
	for (const [f, src] of sources) for (const m of src.matchAll(re)) if (!out.has(m[1])) out.set(m[1], f);
	return out;
};
const textUsed = used(/(?<![-\w])color:\s*var\((--[a-z0-9-]+)\)/g);
const fillUsed = used(/background(?:-color)?:\s*var\((--[a-z0-9-]+)\)/g);

test('every text colour a component paints is a modelled reading colour or ink', () => {
	const known = new Set([...READING_COLOURS, ...Object.keys(INKS)]);
	const loose = [...textUsed].filter(([t]) => !known.has(t)).map(([t, f]) => `${t} (${f})`);
	assert.deepEqual(loose, []);
});

test('every fill a component paints is a modelled surface, ink partner or text-free fill', () => {
	const known = new Set([...TEXT_SURFACES, ...Object.values(INKS).flat(), ...TEXT_FREE_FILLS]);
	const toneFill = /^--(accent|info|ok|warn|danger|neutral|violet|teal|role-[a-z]+)-(tint|tint-strong|wash|line)$/;
	const loose = [...fillUsed].filter(([t]) => !known.has(t) && !toneFill.test(t)).map(([t, f]) => `${t} (${f})`);
	assert.deepEqual(loose, []);
});

test('every modelled token resolves to a colour in every theme', () => {
	for (const [id, p] of Object.entries(all))
		for (const t of [...READING_COLOURS, ...TEXT_SURFACES, ...Object.keys(INKS), ...Object.values(INKS).flat()])
			assert.ok(resolve(p, t), `${id} ${t}`);
});

for (const [id, p] of Object.entries(all)) {
	test(`${id}: every reading colour clears 4.5:1 on every surface`, () => {
		const low = [];
		for (const t of READING_COLOURS)
			for (const s of TEXT_SURFACES) {
				const r = contrast(/** @type {string} */ (resolve(p, t)), /** @type {string} */ (resolve(p, s)));
				if (r < TEXT_FLOOR) low.push(`${t} on ${s} ${r.toFixed(2)}`);
			}
		assert.deepEqual(low, []);
	});

	test(`${id}: every ink clears 4.5:1 on its fills`, () => {
		const low = [];
		for (const [ink, fills] of Object.entries(INKS))
			for (const f of fills) {
				const r = contrast(/** @type {string} */ (resolve(p, ink)), /** @type {string} */ (resolve(p, f)));
				if (r < TEXT_FLOOR) low.push(`${ink} on ${f} ${r.toFixed(2)}`);
			}
		assert.deepEqual(low, []);
	});
}

test('a nested [data-theme] or [data-paper] re-derives every alias that reads the palette', () => {
	const decls = Object.entries(rootDecls);
	const derived = new Set(decls.filter(([k]) => k.startsWith('--c-')).map(([k]) => k));
	for (let grew = true; grew; ) {
		grew = false;
		for (const [k, v] of decls)
			if (!derived.has(k) && [...v.matchAll(/var\((--[a-z0-9-]+)/g)].some((m) => derived.has(m[1]))) {
				derived.add(k);
				grew = true;
			}
	}
	const nested = themesCss.match(/^:where\(\[data-theme\], \[data-paper\]\) {([^}]*)}/m)?.[1] ?? '';
	assert.match(nested, /color-scheme: dark;/);
	const redeclared = Object.fromEntries([...nested.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, ' ').trim()]));
	const expected = Object.fromEntries(decls.filter(([k]) => derived.has(k) && !k.startsWith('--c-')).map(([k, v]) => [k, v.replace(/\s+/g, ' ')]));
	assert.deepEqual(redeclared, expected);
});

const TONES = ['accent', 'info', 'ok', 'warn', 'danger'];

/** @param {Record<string, string>} p @param {string} name @param {string} surface */
const tintOver = (p, name, surface) => {
	const m = rootDecls[name]?.match(/^color-mix\(in srgb, var\((--[a-z0-9-]+)\) (\d+)%, transparent\)$/);
	assert.ok(m, `${name} is a translucent tone mix`);
	return mixSrgb(/** @type {string} */ (resolve(p, m[1])), surface, Number(m[2]) / 100);
};

for (const [id, p] of Object.entries(all)) {
	test(`${id}: tone text clears 4.5:1 on its tint, wash and every surface; --text on the strong tint`, () => {
		const low = [];
		const text = /** @type {string} */ (resolve(p, '--text'));
		for (const t of TONES) {
			const ink = /** @type {string} */ (resolve(p, `--${t}-text`));
			for (const s of TEXT_SURFACES) {
				const surface = /** @type {string} */ (resolve(p, s));
				for (const f of [surface, tintOver(p, `--${t}-tint`, surface)])
					if (contrast(ink, f) < TEXT_FLOOR) low.push(`--${t}-text on ${f} (${s}) ${contrast(ink, f).toFixed(2)}`);
				const strong = tintOver(p, `--${t}-tint-strong`, surface);
				if (contrast(text, strong) < TEXT_FLOOR) low.push(`--text on --${t}-tint-strong (${s})`);
			}
			const wash = /** @type {string} */ (resolve(p, `--${t}-wash`));
			if (contrast(ink, wash) < TEXT_FLOOR) low.push(`--${t}-text on --${t}-wash`);
		}
		assert.deepEqual(low, []);
	});
}

const HUES = ['violet', 'teal'];

for (const [id, p] of Object.entries(all)) {
	test(`${id}: hue text clears 4.5:1 on its tint over every surface`, () => {
		const low = [];
		for (const h of HUES) {
			const ink = /** @type {string} */ (resolve(p, `--${h}-text`));
			for (const s of TEXT_SURFACES) {
				const f = tintOver(p, `--${h}-tint`, /** @type {string} */ (resolve(p, s)));
				if (contrast(ink, f) < TEXT_FLOOR) low.push(`--${h}-text on --${h}-tint (${s}) ${contrast(ink, f).toFixed(2)}`);
			}
		}
		assert.deepEqual(low, []);
	});
}

test('overlays dim the page through --scrim', () => {
	assert.equal(rootDecls['--scrim'], 'rgba(0, 0, 0, 0.55)');
});
