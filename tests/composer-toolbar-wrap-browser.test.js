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

/** @param {string} entry @param {{ width: number, height: number }} viewport */
async function open(entry, viewport) {
	const [bundle, styles] = await Promise.all([
		buildFixture(entry),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	const page = await instance.newPage({ viewport });
	await page.setContent(
		`<!doctype html><html lang="en" data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	return { instance, page };
}

test('a Composer toolbar whose start group is too wide wraps its end group onto a row of its own instead of overlapping', { skip }, async () => {
	const { instance, page } = await open('mount-composer-toolbar.js', { width: 390, height: 844 });
	try {
		const got = await page.evaluate(() => {
			const start = /** @type {HTMLElement} */ (document.querySelector('.toolbar-start'));
			const end = /** @type {HTMLElement} */ (document.querySelector('.toolbar-end'));
			const s = start.getBoundingClientRect();
			const e = end.getBoundingClientRect();
			const overlap = Math.min(s.right, e.right) - Math.max(s.left, e.left) > 0.5 && Math.min(s.bottom, e.bottom) - Math.max(s.top, e.top) > 0.5;
			return { overlap, endBelow: e.top >= s.bottom - 0.5, endRight: e.right, toolbarRight: /** @type {HTMLElement} */ (end.parentElement).getBoundingClientRect().right };
		});
		assert.equal(got.overlap, false, JSON.stringify(got));
		assert.ok(got.endBelow, `the end group moves below: ${JSON.stringify(got)}`);
		assert.ok(Math.abs(got.endRight - got.toolbarRight) < 1, `and keeps to the end: ${JSON.stringify(got)}`);
	} finally {
		await instance.close();
	}
});
