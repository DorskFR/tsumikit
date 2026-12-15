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
			buildFixture('mount-tabs-touch.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/**
 * Mounts one fixture case and runs `probe` in the page right after mount, before any ResizeObserver callback,
 * so a result that depends on the narrow layout proves the CSS gives it on the first paint.
 * @template T
 * @param {string} which
 * @param {{ width: number, coarse?: boolean }} viewport
 * @param {(page: any) => Promise<T>} probe
 * @returns {Promise<T>}
 */
async function withFixture(which, { width, coarse = false }, probe) {
	const instance = await browser.launch();
	try {
		const context = await instance.newContext({ viewport: { width, height: 800 }, hasTouch: coarse, isMobile: coarse });
		const page = await context.newPage();
		await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate((/** @type {string} */ w) => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props: { which: w } });
			flushSync();
		}, which);
		return await probe(page);
	} finally {
		await instance.close();
	}
}

test('on touch, a pill tab strip is as tall as its 44px actions and each tab still answers taps over the full 44px', { skip }, async () => {
	const got = await withFixture('tabs', { width: 390, coarse: true }, async (page) => {
		const rows = await page.evaluate(() => {
			const q = (/** @type {string} */ s) => document.querySelector(s);
			const h = (/** @type {string} */ s) => Math.round(/** @type {Element} */ (q(s)).getBoundingClientRect().height);
			const tab = /** @type {HTMLElement} */ (q('#tabs [role=tab]'));
			const r = tab.getBoundingClientRect();
			const strip = /** @type {HTMLElement} */ (q('#tabs [role=tablist]')).getBoundingClientRect();
			return {
				strip: h('#tabs [role=tablist]'),
				action: h('#tabs .actions .btn'),
				hitTop: document.elementFromPoint(r.left + r.width / 2, strip.top + 1)?.closest('[role=tab]') === tab,
				hitBottom: document.elementFromPoint(r.left + r.width / 2, strip.bottom - 1)?.closest('[role=tab]') === tab
			};
		});
		const close = page.locator('#tabs [role=tab]').first().locator('button');
		await close.tap();
		return { ...rows, closed: await page.locator('#closed').textContent() };
	});
	assert.deepEqual(got, { strip: 44, action: 44, hitTop: true, hitBottom: true, closed: 'readme' });
});
