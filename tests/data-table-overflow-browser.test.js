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

test('at 390px a wide table scrolls inside itself, never the page, and shades the hidden side', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-data-table-overflow.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 844 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body style="margin:0;padding:16px"></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props: {} });
			flushSync();
		});
		const root = page.locator('[data-tsu="DataTable"]');
		await page.waitForFunction(() => document.querySelector('[data-tsu="DataTable"]')?.getAttribute('data-overflow') === 'end');
		const state = () =>
			page.evaluate(() => {
				const el = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="DataTable"]'));
				const edges = /** @type {HTMLElement} */ (el.querySelector('.dt-edges'));
				const box = el.getBoundingClientRect();
				const opacity = (/** @type {string} */ p) => getComputedStyle(edges, p).opacity;
				const right = edges.getBoundingClientRect();
				return {
					page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
					overflow: el.getAttribute('data-overflow'),
					start: opacity('::before'),
					end: opacity('::after'),
					edgesLeft: right.left - box.left,
					edgesWidth: right.width,
					client: el.clientWidth,
					scrollHeight: el.scrollHeight,
					clientHeight: el.clientHeight
				};
			});
		const atStart = await state();
		assert.ok(atStart.page <= 0, 'the page never widens');
		assert.equal(atStart.overflow, 'end');
		assert.equal(atStart.scrollHeight, atStart.clientHeight, 'the edge layer adds no vertical scroll');
		await page.waitForFunction(() => {
			const e = document.querySelector('.dt-edges');
			return e && getComputedStyle(e, '::after').opacity === '1' && getComputedStyle(e, '::before').opacity === '0';
		});
		await root.evaluate((/** @type {Element} */ el) => el.scrollTo({ left: el.scrollWidth }));
		await page.waitForFunction(() => document.querySelector('[data-tsu="DataTable"]')?.getAttribute('data-overflow') === 'start');
		const atEnd = await state();
		assert.equal(Math.round(atEnd.edgesLeft), 1, 'the layer stays pinned to the scrollport while the table scrolls');
		assert.equal(atEnd.edgesWidth, atEnd.client);
		assert.ok(atEnd.page <= 0);
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.waitForFunction(() => !document.querySelector('[data-tsu="DataTable"]')?.hasAttribute('data-overflow'));
	} finally {
		await instance.close();
	}
});
