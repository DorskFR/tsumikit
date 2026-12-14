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

test('a GlyphStack inline run wraps inside a narrow box instead of running past it', { skip }, async () => {
	const { page, close } = await open('GlyphStackWrapMount.js');
	try {
		const got = await page.evaluate(() => {
			return ['box', 'one'].map((id) => {
				const box = /** @type {HTMLElement} */ (document.getElementById(id));
				const label = /** @type {HTMLElement} */ (box.querySelector('.dot-row > :not(.dot)'));
				return {
					id,
					box: box.getBoundingClientRect().right,
					run: /** @type {HTMLElement} */ (box.querySelector('[data-tsu="GlyphStack"]')).getBoundingClientRect().right,
					label: label.getBoundingClientRect().right,
					ellipsis: getComputedStyle(label).textOverflow
				};
			});
		});
		for (const g of got) assert.ok(g.run <= g.box + 0.5 && g.label <= g.box + 0.5 && g.ellipsis === 'ellipsis', JSON.stringify(g));
	} finally {
		await close();
	}
});
