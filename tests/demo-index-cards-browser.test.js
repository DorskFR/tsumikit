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
const read = (/** @type {string} */ p) => readFile(new URL(p, import.meta.url), 'utf8');
const gridTag = (/** @type {string} */ src) => src.match(/<AutoGrid [^>]*>/)?.[0];

test('the demo index grid is the one the fixture measures', async () => {
	const [index, fixture] = await Promise.all([
		read('../src/demo/framework/DemoIndex.svelte'),
		read('./fixtures/DemoIndexCardsFixture.svelte')
	]);
	assert.equal(gridTag(index), '<AutoGrid min="16rem" gap="var(--sp-3)" align="stretch">');
	assert.equal(gridTag(fixture), gridTag(index));
});

test('cards side by side on the demo index share one height, whatever their description length', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-demo-index-cards.js'),
		Promise.all(['tokens', 'themes', 'reset', 'utilities'].map((f) => read(`../src/lib/styles/${f}.css`))).then((p) =>
			p.join('\n')
		)
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 900, height: 900 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		const rows = await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
			/** @type {Record<string, number[]>} */
			const by = {};
			for (const card of document.querySelectorAll('.demo-index__card')) {
				const r = card.getBoundingClientRect();
				(by[Math.round(r.top)] ??= []).push(Math.round(r.height));
			}
			return Object.values(by);
		});
		assert.deepEqual(rows.map((/** @type {number[]} */ r) => r.length), [3, 1], `three cards then one at 844px: ${JSON.stringify(rows)}`);
		assert.equal(new Set(rows[0]).size, 1, `heights in a row differ: ${rows[0]}`);
	} finally {
		await instance.close();
	}
});
