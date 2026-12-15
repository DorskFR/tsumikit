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
			buildFixture('mount-card-attention.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];
const THEMES = ['dark', ...new Set([...styles.matchAll(/^\[data-theme="([a-z]+)"\]/gm)].map((m) => m[1]))];

/** @param {number[]} c */
const lum = (c) => c.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
/** @param {number[]} a @param {number[]} b */
const ratio = (a, b) => {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
};

test('muted text on an attention Card keeps 4.5:1 whatever the parent paints, in every built-in theme', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 400, height: 200 }, reducedMotion: 'reduce' });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}body{background:var(--bg);margin:0;padding:8px}*{transition:none!important}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		/** @type {string[]} */
		const failing = [];
		/** @type {Record<string, number>} */
		const ratios = {};
		for (const t of THEMES) {
			await page.evaluate((/** @type {string} */ t) => (document.documentElement.dataset.theme = t), t);
			const { muted, x, y } = await page.evaluate(() => {
				const m = /** @type {HTMLElement} */ (document.querySelector('.card-attention .tone-muted'));
				const r = m.getBoundingClientRect();
				const card = /** @type {HTMLElement} */ (m.closest('.card')).getBoundingClientRect();
				const ctx = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'));
				ctx.fillStyle = getComputedStyle(m).color;
				ctx.fillRect(0, 0, 1, 1);
				return { muted: [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)], x: Math.round((r.right + card.right) / 2), y: Math.round(r.top + r.height / 2) };
			});
			const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
			const bg = await page.evaluate(async (/** @type {string} */ b64) => {
				const img = new Image();
				img.src = `data:image/png;base64,${b64}`;
				await img.decode();
				const ctx = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'));
				ctx.drawImage(img, 0, 0);
				return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
			}, png.toString('base64'));
			ratios[t] = ratio(muted, bg);
			if (ratios[t] < 4.5) failing.push(`${t} ${ratios[t].toFixed(2)}`);
		}
		assert.equal(Object.keys(ratios).length, THEMES.length);
		assert.deepEqual(failing, []);
	} finally {
		await instance.close();
	}
});
