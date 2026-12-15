import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { artworkGradient, artworkHue } from '../src/lib/artwork.ts';
import { buildFixture } from './fixtures/build.mjs';

const PLAYWRIGHT = 'playwright';

/** @returns {Promise<any>} */
async function chromium() {
	try {
		const { chromium } = await import(PLAYWRIGHT);
		await (await chromium.launch()).close();
		return chromium;
	} catch {
		return null;
	}
}

const browser = await chromium();
const skip = browser ? false : 'playwright chromium cannot launch';
const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-artwork-initials.js'),
			Promise.all(
				['font', 'tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];
const THEMES = ['dark', ...new Set([...styles.matchAll(/\[data-theme="([a-z]+)"\]/g)].map((m) => m[1]))];

/** One seed per hue, so every gradient the kit can produce is measured. */
function seedPerHue() {
	/** @type {string[]} */
	const seeds = Array(360);
	let found = 0;
	for (let i = 0; found < 360; i++) {
		const h = artworkHue(`s${i}`);
		if (!seeds[h]) {
			seeds[h] = `s${i}`;
			found++;
		}
	}
	return seeds;
}

/** @param {(page: any) => Promise<any>} fn */
async function withPage(fn, theme = 'dark') {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 1200, height: 800 } });
		await page.setContent(
			`<!doctype html><html data-theme="${theme}"><head><style>${styles}body{font-family:var(--font-sans)}</style></head><body><div id="root"></div></body></html>`
		);
		return await fn(page);
	} finally {
		await instance.close();
	}
}

test('Artwork initials reach 4.5:1 on every seeded gradient in every built-in theme', { skip }, async () => {
	const stops = seedPerHue().map((seed) => [...artworkGradient(seed).matchAll(/color-mix\(.*?\)\)/g)].map((m) => m[0]));
	assert.ok(stops.every((s) => s.length === 2));
	const worst = await withPage((page) =>
		page.evaluate(
			(/** @type {{ themes: string[], stops: string[][] }} */ { themes, stops }) => {
				const probe = document.createElement('div');
				document.body.append(probe);
				const rgb = (/** @type {string} */ c) => {
					probe.style.color = c;
					const v = getComputedStyle(probe).color;
					const n = (v.match(/[\d.]+/g) ?? []).map(Number);
					return v.startsWith('color(srgb') ? n.slice(0, 3).map((x) => x * 255) : n.slice(0, 3);
				};
				const lum = (/** @type {number[]} */ c) =>
					c.map((x) => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
				const ratio = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
					const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
					return (x + 0.05) / (y + 0.05);
				};
				/** @type {Record<string, number>} */
				const out = {};
				for (const t of themes) {
					document.documentElement.dataset.theme = t;
					const ink = rgb('var(--text)');
					out[t] = Math.min(...stops.flat().map((/** @type {string} */ s) => ratio(ink, rgb(s))));
				}
				return out;
			},
			{ themes: THEMES, stops }
		)
	);
	assert.equal(Object.keys(worst).length, THEMES.length);
	const failing = Object.entries(worst).filter(([, r]) => r < 4.5);
	assert.deepEqual(failing, [], `themes under 4.5:1: ${failing.map(([t, r]) => `${t} ${r.toFixed(2)}`).join(', ')}`);
});

test('Artwork initials are solid, sized on the type scale, never clipped, and hidden on tiles under 1.75rem', { skip }, async () => {
	const result = await withPage(async (page) => {
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			const sizes = ['24px', '32px', '40px', '48px', '64px', '80px', '104px', '128px', '200px', '390px'];
			for (const aspect of ['1/1', '16/9', '390/176']) {
				const target = document.createElement('div');
				document.getElementById('root')?.append(target);
				mount(Fixture, { target, props: { sizes, aspect, seeds: ['Mariana Wells', 'Wide Woods'] } });
			}
			flushSync();
		});
		return page.evaluate(() => {
			const probe = document.createElement('div');
			document.body.append(probe);
			const scale = ['xs', 'sm', 'base', 'lg', 'xl', '2xl'].map((s) => {
				probe.style.fontSize = `var(--fs-${s})`;
				return getComputedStyle(probe).fontSize;
			});
			return {
				scale,
				tiles: [...document.querySelectorAll('[data-tsu=Artwork]')].map((art) => {
					const el = /** @type {HTMLElement} */ (art.querySelector('.initials'));
					const a = art.getBoundingClientRect();
					const r = el.getBoundingClientRect();
					const cs = getComputedStyle(el);
					return {
						width: a.width,
						shown: cs.display !== 'none',
						fontSize: cs.fontSize,
						opacity: cs.opacity,
						inside: r.left >= a.left && r.right <= a.right && r.top >= a.top && r.bottom <= a.bottom,
						fits: el.scrollWidth <= el.clientWidth + 0.5
					};
				})
			};
		});
	});
	assert.equal(result.tiles.length, 60);
	for (const t of result.tiles) {
		if (t.width < 32) {
			assert.equal(t.shown, false, `${t.width}px tile hides its initials`);
			continue;
		}
		assert.ok(t.shown, `${t.width}px tile shows its initials`);
		assert.ok(result.scale.includes(t.fontSize), `${t.width}px tile: ${t.fontSize} is a scale step (${result.scale})`);
		assert.equal(t.opacity, '1');
		assert.ok(t.inside && t.fits, `${t.width}px tile clips its initials`);
	}
	const sizes = new Set(result.tiles.filter((/** @type {{ shown: boolean }} */ t) => t.shown).map((/** @type {{ fontSize: string }} */ t) => t.fontSize));
	assert.ok(sizes.size >= 5, `initials grow with the tile: ${[...sizes]}`);
});
