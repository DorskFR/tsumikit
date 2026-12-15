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
			buildFixture('mount-kit-rows.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/**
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

test('a compact Toolbar sizes its control children and its … trigger to one 32px row; a default one matches its 40px buttons', { skip }, async () => {
	const got = await withFixture('toolbar', { width: 1024 }, (page) =>
		page.evaluate(() => {
			const h = (/** @type {string} */ s) => Math.round(/** @type {HTMLElement} */ (document.querySelector(s)).getBoundingClientRect().height);
			return {
				compact: [h('#compact [role=radiogroup]'), h('#compact .toolbar > .btn'), h('#compact .tb-more .pop-trigger')],
				default: [h('#default .toolbar > .btn'), h('#default .tb-more .pop-trigger')]
			};
		})
	);
	assert.deepEqual(got, { compact: [32, 32, 32], default: [40, 40] });
});

test('FontScalePicker draws its trigger as an icon, with no text baseline, and keeps its name', { skip }, async () => {
	const got = await withFixture('font', { width: 1024 }, (page) =>
		page.evaluate(() => {
			const trigger = /** @type {HTMLElement} */ (document.querySelector('.pop-trigger'));
			const glyph = /** @type {HTMLElement} */ (trigger.querySelector('[data-tsu=FontScalePicker]'));
			return {
				svg: !!glyph.querySelector('svg'),
				text: trigger.innerText.trim(),
				pseudo: getComputedStyle(glyph, '::before').content,
				name: trigger.getAttribute('aria-label')
			};
		})
	);
	assert.deepEqual(got, { svg: true, text: '', pseudo: 'none', name: 'Text size' });
});

test('on touch, stacked labelled Switches never share a hit area', { skip }, async () => {
	const got = await withFixture('switches', { width: 390, coarse: true }, (page) =>
		page.evaluate(() => {
			const [a, b] = [...document.querySelectorAll('.switch')].map((el) => {
				const r = el.getBoundingClientRect();
				const before = getComputedStyle(el, '::before');
				return { top: r.top + Number.parseFloat(before.top), bottom: r.bottom - Number.parseFloat(before.bottom) };
			});
			return { firstEnds: a.bottom, secondStarts: b.top };
		})
	);
	assert.ok(got.firstEnds <= got.secondStarts, `slabs overlap ${JSON.stringify(got)}`);
});
