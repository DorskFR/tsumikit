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
			buildFixture('mount-kit-polish.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/**
 * @template T
 * @param {string} which
 * @param {number} width
 * @param {(page: any) => Promise<T>} probe
 * @returns {Promise<T>}
 */
async function withFixture(which, width, probe) {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width, height: 800 } });
		await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body style="margin:0"></body></html>`);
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

/** @param {any} page @param {string} sel */
const box = (page, sel) =>
	page.$eval(sel, (/** @type {HTMLElement} */ el) => {
		const r = el.getBoundingClientRect();
		return { x: r.x, y: r.y, width: r.width, height: r.height };
	});

test('an icon-only Menu trigger keeps its box in narrow fixed-layout table cells and shrinking rows', { skip }, async () => {
	const widths = async (/** @type {string} */ which) =>
		withFixture(which, 320, (page) =>
			page.$$eval('.pop-trigger', (/** @type {HTMLElement[]} */ els) => els.map((el) => el.getBoundingClientRect().width))
		);
	const got = [...(await widths('menu')), ...(await widths('menu-narrow'))];
	assert.equal(got.length, 3);
	for (const w of got) assert.ok(w >= 32, `a trigger is ${w}px wide`);
});

test('inline NavBar items switch to icon-over-label together, so every label shares one baseline', { skip }, async () => {
	for (const width of [340, 390, 1024]) {
		const tops = await withFixture('navbar', width, (page) =>
			page.$$eval('#navbar .navbar-label', (/** @type {HTMLElement[]} */ els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
		);
		assert.equal(new Set(tops).size, 1, `label tops at ${width}px: ${tops.join(', ')}`);
	}
	const stacked = await withFixture('navbar', 340, (page) =>
		page.$$eval('#navbar .navbar-link', (/** @type {HTMLElement[]} */ els) =>
			els.map((el) => /** @type {HTMLElement} */ (el.querySelector('.navbar-label')).getBoundingClientRect().top > /** @type {HTMLElement} */ (el.querySelector('.navbar-glyph')).getBoundingClientRect().bottom - 1)
		)
	);
	assert.deepEqual(stacked, [true, true, true, true]);
	const inline = await withFixture('navbar', 1024, (page) =>
		page.$$eval('#navbar .navbar-link', (/** @type {HTMLElement[]} */ els) =>
			els.map((el) => /** @type {HTMLElement} */ (el.querySelector('.navbar-label')).getBoundingClientRect().left >= /** @type {HTMLElement} */ (el.querySelector('.navbar-glyph')).getBoundingClientRect().right)
		)
	);
	assert.deepEqual(inline, [true, true, true, true]);
});

test('EmojiPicker size="sm" makes the trigger as tall as a reaction Toggle', { skip }, async () => {
	const got = await withFixture('reactions', 390, async (page) => ({
		toggle: await box(page, '#reactions .toggle'),
		trigger: await box(page, '#reactions .pop-trigger')
	}));
	assert.equal(got.trigger.height, got.toggle.height);
});

test('a TimeDisplay toggle is as tall as a box="sm" transport button', { skip }, async () => {
	const got = await withFixture('transport', 390, async (page) => ({
		button: await box(page, '#transport .btn'),
		time: await box(page, '#transport .td')
	}));
	assert.equal(got.time.height, got.button.height);
	assert.equal(got.time.y, got.button.y);
});

test('a custom-colour Dot glow is the --glow-current token in the dot colour', { skip }, async () => {
	const got = await withFixture('dot', 390, (page) =>
		page.evaluate(() => {
			const dot = /** @type {HTMLElement} */ (document.querySelector('#dot .dot'));
			const before = getComputedStyle(dot).boxShadow;
			document.documentElement.style.setProperty('--glow-current', '0 0 9px currentColor');
			return { before, after: getComputedStyle(dot).boxShadow };
		})
	);
	assert.equal(got.before, 'rgb(10, 200, 30) 0px 0px 6px 0px');
	assert.equal(got.after, 'rgb(10, 200, 30) 0px 0px 9px 0px');
});
