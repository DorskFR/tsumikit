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
const [combobox, richSelect, styles] = browser
	? await Promise.all([
			buildFixture('mount-combobox.js'),
			buildFixture('mount-rich-select.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', '', ''];

/**
 * @param {string} bundle
 * @param {{ coarse: boolean, open?: string, css?: string }} opts
 * @returns {Promise<{ heights: number[], centred: boolean[] }>}
 */
async function optionHeights(bundle, { coarse, open, css = '' }) {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: coarse, isMobile: coarse });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}${css}</style></head><body><div id="root" style="width:16rem"></div></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.getElementById('root') });
			flushSync();
		});
		if (open) await page.click(open);
		await page.waitForSelector('[role=option]:visible');
		return await page.evaluate(() => {
			const options = [...document.querySelectorAll('[role=option]')];
			return {
				heights: options.map((el) => el.getBoundingClientRect().height),
				centred: options.map((el) => {
					const box = el.getBoundingClientRect();
					const range = document.createRange();
					range.selectNodeContents(el);
					const text = range.getBoundingClientRect();
					return Math.abs(text.top - box.top - (box.bottom - text.bottom)) <= 2;
				})
			};
		});
	} finally {
		await instance.close();
	}
}

for (const [name, bundle, open, count, css] of /** @type {const} */ ([
	['Combobox', () => combobox, undefined, 3, ''],
	['RichSelect', () => richSelect, '.rs-trigger', 4, '.rs-trailing { display: none !important }']
])) {
	test(`${name} options are at least 44px tall on a coarse pointer, label centred`, { skip }, async () => {
		const { heights, centred } = await optionHeights(bundle(), { coarse: true, open, css });
		assert.equal(heights.length, count);
		for (const height of heights) assert.ok(height >= 44, `${name} option is ${height}px tall`);
		assert.deepEqual(centred, heights.map(() => true));
	});

	test(`${name} options keep their compact height on a fine pointer`, { skip }, async () => {
		const { heights } = await optionHeights(bundle(), { coarse: false, open, css });
		assert.equal(heights.length, count);
		for (const height of heights) assert.ok(height < 44, `${name} option is ${height}px tall`);
	});
}
