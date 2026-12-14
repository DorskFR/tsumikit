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

test('on a touch screen FilterChips chips grow a tall hit slab that never reaches into the previous chip', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-filter-chips-slab.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const context = await instance.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
		const page = await context.newPage();
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		const got = await page.evaluate(() => {
			/** @param {Element} el */
			const hit = (el) => {
				const r = el.getBoundingClientRect();
				const cs = getComputedStyle(el, '::before');
				return { left: r.left + Number.parseFloat(cs.left), right: r.right - Number.parseFloat(cs.right), height: r.height - Number.parseFloat(cs.top) - Number.parseFloat(cs.bottom), boxLeft: r.left, boxRight: r.right };
			};
			return ['single', 'multiple'].map((id) =>
				Array.from(/** @type {HTMLElement} */ (document.getElementById(id)).querySelectorAll('.row > *'), (c) => hit(c))
			);
		});
		for (const [i, chips] of got.entries()) {
			assert.equal(chips.length, 3, JSON.stringify(got));
			for (let k = 1; k < chips.length; k++) {
				assert.ok(chips[k].left >= chips[k - 1].boxRight - 0.5, `group ${i}, chip ${k}: slab stays out of the previous chip ${JSON.stringify(chips)}`);
				assert.ok(chips[k].height >= 40, `group ${i}, chip ${k}: slab is touch tall ${JSON.stringify(chips[k])}`);
			}
		}
	} finally {
		await instance.close();
	}
});
