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
			buildFixture('mount-reading-surface.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];
const THEMES = ['dark', ...new Set([...styles.matchAll(/^\[data-theme="([a-z]+)"\]/gm)].map((m) => m[1]))];
const PAPERS = ['light', 'sepia', 'dark'];

/** @param {number[]} c */
const lum = (c) => c.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
/** @param {number[]} a @param {number[]} b */
const ratio = (a, b) => {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
};

test('each paper keeps its own colours and 4.5:1 text, muted text and links under every app theme', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 400, height: 600 } });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}body{background:var(--bg);margin:0}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		/** @type {string[]} */
		const failing = [];
		/** @type {Record<string, Set<string>>} */
		const paperBg = Object.fromEntries(PAPERS.map((p) => [p, new Set()]));
		/** @type {Set<string>} */
		const chromeBg = new Set();
		for (const t of THEMES) {
			await page.evaluate((/** @type {string} */ t) => (document.documentElement.dataset.theme = t), t);
			const read = await page.evaluate((/** @type {string[]} */ papers) => {
				const ctx = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d', { willReadFrequently: true }));
				const rgb = (/** @type {string} */ c) => {
					ctx.clearRect(0, 0, 1, 1);
					ctx.fillStyle = c;
					ctx.fillRect(0, 0, 1, 1);
					return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
				};
				const css = (/** @type {string} */ sel, /** @type {'color' | 'backgroundColor'} */ prop) =>
					rgb(getComputedStyle(/** @type {Element} */ (document.querySelector(sel)))[prop]);
				return {
					chrome: css('body', 'backgroundColor'),
					papers: papers.map((p) => ({
						p,
						bg: css(`.paper-${p}`, 'backgroundColor'),
						body: css(`.paper-${p} .body`, 'color'),
						muted: css(`.paper-${p} .muted`, 'color'),
						link: css(`.paper-${p} a`, 'color')
					}))
				};
			}, PAPERS);
			chromeBg.add(String(read.chrome));
			for (const { p, bg, body, muted, link } of read.papers) {
				paperBg[p].add(String(bg));
				for (const [name, fg] of /** @type {const} */ ([['text', body], ['muted', muted], ['link', link]])) {
					const r = ratio(fg, bg);
					if (r < 4.5) failing.push(`${t}/${p} ${name} ${r.toFixed(2)}`);
				}
			}
		}
		assert.deepEqual(failing, []);
		for (const p of PAPERS) assert.equal(paperBg[p].size, 1, `${p} paper follows the app theme: ${[...paperBg[p]].join(' / ')}`);
		assert.ok(chromeBg.size > 3, 'the chrome around the papers follows the app theme');
		assert.equal(new Set(PAPERS.map((p) => [...paperBg[p]][0])).size, 3, 'the three papers differ');
	} finally {
		await instance.close();
	}
});
