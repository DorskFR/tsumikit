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

test('on a touch screen SortableList rows are a touch target apart and neighbouring arrow hit areas do not overlap', { skip }, async () => {
	const { page, close } = await open('SortableListOrdinalMount.js', { hasTouch: true, isMobile: true });
	try {
		const got = await page.evaluate(() => {
			/** @param {Element} b */
			const hit = (b) => {
				const r = b.getBoundingClientRect();
				const s = getComputedStyle(b, '::after');
				const px = (/** @type {string} */ v) => (v.endsWith('px') ? parseFloat(v) : 0);
				return { l: r.left + Math.min(0, px(s.left)), r: r.right - Math.min(0, px(s.right)), t: r.top + Math.min(0, px(s.top)), b: r.bottom - Math.min(0, px(s.bottom)) };
			};
			const rows = [...document.querySelectorAll('.sl-lift')].map((r) => r.getBoundingClientRect());
			const arrows = [...document.querySelectorAll('.sl-arrows')].map((g) => [...g.querySelectorAll('button')].map(hit));
			return { pitch: rows.slice(1).map((r, i) => r.top - rows[i].top), arrows };
		});
		for (const p of got.pitch) assert.ok(p >= 44, `row pitch ${p}`);
		for (const [a, b] of got.arrows) assert.ok(!(a.r > b.l + 0.5 && b.r > a.l + 0.5), `arrow hit areas overlap ${JSON.stringify([a, b])}`);
	} finally {
		await close();
	}
});
