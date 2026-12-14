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

/** @param {string} entry @param {Record<string, unknown>} [context] */
async function open(entry, context = {}) {
	const [bundle, styles] = await Promise.all([
		buildFixture(entry),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	const page = await (await instance.newContext({ viewport: { width: 800, height: 900 }, ...context })).newPage();
	await page.setContent(
		`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	return { page, close: () => instance.close() };
}

test('Carousel dots are as tall as the prev/next buttons beside them', { skip }, async () => {
	const { page, close } = await open('CarouselDotsMount.js');
	try {
		const got = await page.evaluate(() => {
			const dots = [...document.querySelectorAll('.dot')].map((d) => d.getBoundingClientRect());
			const prev = /** @type {HTMLElement} */ (document.querySelector('.bar [data-tsu="IconButton"], .bar button:not(.dot)')).getBoundingClientRect();
			return { dot: dots[0].height, prev: prev.height, pitch: dots[1].left - dots[0].left, width: dots[0].width };
		});
		assert.equal(got.dot, got.prev, JSON.stringify(got));
		assert.ok(got.width >= 24 && got.pitch >= 24, `24px targets on fine pointers ${JSON.stringify(got)}`);
	} finally {
		await close();
	}
});

test('on a touch screen each Carousel dot is a 44px target and neighbouring hit areas do not overlap', { skip }, async () => {
	const { page, close } = await open('CarouselDotsMount.js', { hasTouch: true, isMobile: true });
	try {
		const got = await page.evaluate(() =>
			[...document.querySelectorAll('.dot')].map((d) => {
				const r = d.getBoundingClientRect();
				const slab = getComputedStyle(d, '::before');
				const top = parseFloat(slab.top);
				const bottom = parseFloat(slab.bottom);
				return { left: r.left, right: r.right, hitHeight: r.height - top - bottom };
			})
		);
		for (const d of got) assert.ok(d.right - d.left >= 44 && d.hitHeight >= 44, JSON.stringify(d));
		for (let i = 1; i < got.length; i++) assert.ok(got[i].left >= got[i - 1].right - 0.5, `no overlap ${JSON.stringify(got)}`);
	} finally {
		await close();
	}
});
