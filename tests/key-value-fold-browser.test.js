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

test('KeyValue columns=2 folds to one pair per row in a narrow box with doubled text and keeps two pairs when wide', { skip }, async () => {
	const { page, close } = await open('KeyValueFoldMount.js');
	try {
		const got = await page.evaluate(() => {
			/** @param {string} id */
			const measure = (id) => {
				const box = /** @type {HTMLElement} */ (document.getElementById(id));
				const rows = [...box.querySelectorAll('.kv-row')].map((r) => r.getBoundingClientRect());
				const overflow = [...box.querySelectorAll('.kv-value')].some((v) => v.scrollWidth > v.clientWidth + 1);
				return { lefts: new Set(rows.map((r) => Math.round(r.left))).size, overflow };
			};
			return { narrow: measure('narrow'), wide: measure('wide') };
		});
		assert.equal(got.narrow.lefts, 1, `narrow: one column of pairs ${JSON.stringify(got)}`);
		assert.equal(got.narrow.overflow, false, `narrow: values fit ${JSON.stringify(got)}`);
		assert.equal(got.wide.lefts, 2, `wide: two columns of pairs ${JSON.stringify(got)}`);
	} finally {
		await close();
	}
});
