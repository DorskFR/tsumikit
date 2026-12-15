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
			buildFixture('mount-navbar-fit.js'),
			Promise.all(['tokens', 'themes', 'reset'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))).then((p) => p.join('\n'))
		])
	: ['', ''];
const ITEMS = ['Today', 'Practice', 'Lecture', 'Grammar', 'Tasks', 'Progress', 'Me'].map((label) => ({ value: label, label, icon: 'home' }));

test('a fitted NavBar label takes the largest type-scale step its longest word fits, never a size between steps', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 1200, height: 400 } });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body><div id="host"></div></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate((/** @type {typeof ITEMS} */ items) => {
			const { mount, flushSync, NavBar } = /** @type {any} */ (globalThis).__fixture;
			mount(NavBar, { target: document.getElementById('host'), props: { items, label: 'Main', orientation: 'stacked' } });
			flushSync();
		}, ITEMS);
		/** @type {{ micro: number, xs: number }} */
		const steps = await page.evaluate(() => {
			const s = getComputedStyle(document.documentElement);
			const px = (/** @type {string} */ v) => {
				const probe = document.createElement('div');
				probe.style.fontSize = v;
				document.body.append(probe);
				const n = Number.parseFloat(getComputedStyle(probe).fontSize);
				probe.remove();
				return n;
			};
			return { micro: px(s.getPropertyValue('--fs-micro')), xs: px(s.getPropertyValue('--fs-xs')) };
		});
		assert.deepEqual(steps, { micro: 10, xs: 12 });
		/** @type {Set<number>} */
		const seen = new Set();
		for (const width of [280, 320, 360, 390, 420, 480, 560, 640, 768]) {
			await page.evaluate((/** @type {number} */ w) => (/** @type {HTMLElement} */ (document.getElementById('host')).style.width = `${w}px`), width);
			/** @type {{ size: number, box: number, em: number }[]} */
			const labels = await page.evaluate(() =>
				[...document.querySelectorAll('.navbar-label')].map((l) => ({
					size: Number.parseFloat(getComputedStyle(l).fontSize),
					box: /** @type {HTMLElement} */ (l.parentElement).clientWidth,
					em: Number(/100cqi \/ ([\d.]+)/.exec(l.getAttribute('style') ?? '')?.[1])
				}))
			);
			for (const l of labels) {
				seen.add(l.size);
				const fits = l.box / l.em >= steps.xs;
				assert.equal(l.size, fits ? steps.xs : steps.micro, `${width}px: a ${l.box}px item with a ${l.em}em word`);
			}
		}
		assert.deepEqual([...seen].sort(), [10, 12], 'the sweep crosses the step');
	} finally {
		await instance.close();
	}
});
