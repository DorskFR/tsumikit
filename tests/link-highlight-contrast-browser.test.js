import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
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
			buildFixture('mount-link-highlight.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];
const THEMES = ['dark', ...new Set([...styles.matchAll(/^\[data-theme="([a-z]+)"\]/gm)].map((m) => m[1]))];

/** @param {any} page @param {string} id */
const measure = (page, id) =>
	page.evaluate(
		(/** @type {{ id: string, themes: string[] }} */ { id, themes }) => {
			const ink = /** @type {HTMLElement} */ (document.querySelector(`#${id} .link-ink`));
			const ctx = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d', { willReadFrequently: true }));
			const paint = (/** @type {string[]} */ layers) => {
				ctx.clearRect(0, 0, 1, 1);
				for (const c of layers) {
					ctx.fillStyle = c;
					ctx.fillRect(0, 0, 1, 1);
				}
				return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
			};
			const lum = (/** @type {number[]} */ c) =>
				c.map((x) => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
			/** @type {Record<string, { base: number, marked: number }>} */
			const out = {};
			for (const t of themes) {
				document.documentElement.dataset.theme = t;
				const page = getComputedStyle(document.body).backgroundColor;
				const s = getComputedStyle(ink);
				const fg = paint([page, s.color]);
				const bg = paint([page, (s.backgroundImage.match(/(color\(srgb|rgba?\()[^)]*\)/) ?? ['transparent'])[0]]);
				const plain = paint([page, getComputedStyle(/** @type {Element} */ (ink.closest('.link'))).color]);
				const [a, b] = [lum(fg), lum(bg)].sort((p, q) => q - p);
				const [c, d] = [lum(plain), lum(paint([page]))].sort((p, q) => q - p);
				out[t] = { base: (c + 0.05) / (d + 0.05), marked: (a + 0.05) / (b + 0.05) };
			}
			return out;
		},
		{ id, themes: THEMES }
	);

for (const state of ['hover', 'focus-visible']) {
	test(`a highlighted Link keeps 4.5:1 under its marker on ${state} in every built-in theme`, { skip }, async () => {
		const instance = await browser.launch();
		try {
			const page = await instance.newPage({ viewport: { width: 800, height: 400 }, reducedMotion: 'reduce' });
			await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}body{background:var(--bg)}*,*::before,*::after{transition:none!important}</style></head><body></body></html>`);
			await page.addScriptTag({ content: bundle });
			await page.evaluate(() => {
				const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
				mount(Fixture, { target: document.body });
				flushSync();
			});
			/** @type {string[]} */
			const failing = [];
			for (const id of ['accent', 'info', 'muted']) {
				if (state === 'hover') await page.hover(`#${id}`);
				else {
					await page.mouse.move(0, 0);
					await page.keyboard.press('Tab');
					assert.equal(await page.evaluate(() => document.activeElement?.id), id);
				}
				const marker = await page.evaluate((/** @type {string} */ id) => {
					const s = getComputedStyle(/** @type {Element} */ (document.querySelector(`#${id} .link-ink`)));
					return { size: s.backgroundSize, image: s.backgroundImage };
				}, id);
				assert.equal(marker.size, '100% 100%', `${id} ${state} paints a marker`);
				assert.doesNotMatch(marker.image, /\/ 0\)|rgba\(0, 0, 0, 0\)/, `${id} ${state} marker is not transparent`);
				for (const [t, r] of Object.entries(await measure(page, id))) if (r.base >= 4.5 && r.marked < 4.5) failing.push(`${t} ${id} ${r.marked.toFixed(2)}`);
			}
			assert.deepEqual(failing, []);
		} finally {
			await instance.close();
		}
	});
}
