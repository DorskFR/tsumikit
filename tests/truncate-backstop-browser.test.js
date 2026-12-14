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

test('Truncate ellipsizes its box when even the shortened string is wider than the line', { skip }, async () => {
	const { page, close } = await open('TruncateBackstopMount.js');
	try {
		const got = await page.evaluate(() => {
			const box = /** @type {HTMLElement} */ (document.getElementById('box')).getBoundingClientRect();
			const t = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="Truncate"]'));
			const r = t.getBoundingClientRect();
			return { right: r.right, box: box.right, cut: t.scrollWidth > t.clientWidth, to: getComputedStyle(t).textOverflow };
		});
		assert.ok(got.right <= got.box + 0.5 && got.cut && got.to === 'ellipsis', JSON.stringify(got));
	} finally {
		await close();
	}
});
