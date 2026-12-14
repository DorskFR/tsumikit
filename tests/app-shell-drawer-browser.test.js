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
			buildFixture('mount-app-shell.svelte.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) =>
					readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
				)
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/** @param {any} instance @param {{ width?: number, reducedMotion?: 'reduce' | 'no-preference' }} opts */
async function open(instance, { width = 390, reducedMotion = 'no-preference' } = {}) {
	const page = await instance.newPage({ viewport: { width, height: 700 }, reducedMotion });
	await page.setContent(
		`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture, props } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body, props: props({ open: false, changes: [] }) });
		flushSync();
	});
	return page;
}

/** @param {any} page */
const drawer = (page) =>
	page.evaluate(() => {
		const aside = /** @type {HTMLElement} */ (document.querySelector('aside.shell-sidebar'));
		const main = /** @type {HTMLElement} */ (document.querySelector('main.shell-main')).getBoundingClientRect();
		const cs = getComputedStyle(aside);
		return {
			visibility: cs.visibility,
			translate: cs.translate,
			main: [main.left, main.top, main.width],
			scrollbar: document.documentElement.clientWidth,
			hit: document.elementFromPoint(20, 200)?.closest('aside') !== null
		};
	});

test('the closed phone drawer is hidden, opens without moving the main column, and closes hidden again', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await open(instance);
		const closed = await drawer(page);
		assert.equal(closed.visibility, 'hidden');
		assert.equal(closed.hit, false);
		await page.click('button[aria-label="Toggle navigation"]');
		await page.waitForTimeout(400);
		const opened = await drawer(page);
		assert.equal(opened.visibility, 'visible');
		assert.equal(opened.hit, true);
		assert.deepEqual(opened.main, closed.main);
		assert.equal(opened.scrollbar, closed.scrollbar);
		await page.keyboard.press('Escape');
		await page.waitForTimeout(400);
		assert.equal((await drawer(page)).visibility, 'hidden');
	} finally {
		await instance.close();
	}
});

test('with reduced motion the drawer appears in place, with no slide', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await open(instance, { reducedMotion: 'reduce' });
		await page.click('button[aria-label="Toggle navigation"]');
		const left = await page.evaluate(() => document.querySelector('aside.shell-sidebar')?.getBoundingClientRect().left);
		assert.equal(left, 0);
		await page.waitForTimeout(50);
		assert.equal((await drawer(page)).visibility, 'visible');
	} finally {
		await instance.close();
	}
});

test('the page scroll padding clears the sticky header, so a focused control is never under it', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await open(instance, { width: 1024 });
		const r = await page.evaluate(() => ({
			padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
			header: /** @type {HTMLElement} */ (document.querySelector('.shell-header')).getBoundingClientRect().height
		}));
		assert.ok(r.header > 0);
		assert.equal(Math.round(r.padding), Math.round(r.header));
	} finally {
		await instance.close();
	}
});
