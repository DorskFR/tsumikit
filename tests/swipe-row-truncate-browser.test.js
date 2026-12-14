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

test('a focused SwipeRow action button stays on one line inside its row and carries its full label as title', { skip }, async () => {
	const { page, close } = await open('SwipeRowTruncateMount.js');
	try {
		await page.focus('#before');
		await page.keyboard.press('Tab');
		const got = await page.evaluate(() => {
			const b = /** @type {HTMLElement} */ (document.activeElement);
			const row = /** @type {HTMLElement} */ (document.getElementById('row')).getBoundingClientRect();
			const r = b.getBoundingClientRect();
			const cs = getComputedStyle(b);
			return { part: b.dataset.part, title: b.title, text: b.textContent?.trim(), right: r.right, rowRight: row.right, height: r.height, lh: parseFloat(cs.lineHeight) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), to: cs.textOverflow };
		});
		assert.equal(got.part, 'trailing-button', JSON.stringify(got));
		assert.equal(got.title, got.text, JSON.stringify(got));
		assert.ok(got.right <= got.rowRight + 0.5 && got.height <= got.lh + 1 && got.to === 'ellipsis', JSON.stringify(got));
	} finally {
		await close();
	}
});
