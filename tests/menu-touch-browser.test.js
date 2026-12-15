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
			buildFixture('mount-menu-control.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/** @param {{ coarse: boolean }} opts @returns {Promise<{ buttons: number[], rows: number[] }>} */
async function itemHeights({ coarse }) {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: coarse, isMobile: coarse });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await page.click('.pop-trigger');
		await page.waitForSelector('[role=menuitem]');
		return await page.evaluate(() => {
			const h = (/** @type {string} */ s) => [...document.querySelectorAll(s)].map((el) => el.getBoundingClientRect().height);
			return { buttons: h('button.menu-item'), rows: h('.menu-row') };
		});
	} finally {
		await instance.close();
	}
}

test('Menu items and control rows are at least 44px tall on a coarse pointer', { skip }, async () => {
	const { buttons, rows } = await itemHeights({ coarse: true });
	assert.equal(buttons.length, 2);
	assert.equal(rows.length, 3);
	for (const height of [...buttons, ...rows]) assert.ok(height >= 44, `menu item is ${height}px tall`);
});

test('Menu items keep their compact height on a fine pointer', { skip }, async () => {
	const { buttons } = await itemHeights({ coarse: false });
	assert.deepEqual(buttons, [35.5, 35.5]);
});
