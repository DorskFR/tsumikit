import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { browser, openPages, skip } from './helpers/browser.js';

const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-menu-columns.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/** @typedef {{ label: string | undefined, icon: number | null, text: number | null, tick: number | null, start: number, end: number }} Row */

/**
 * Where each row of the open menu draws its icon, label and tick.
 * @param {{ width: number, iconless?: boolean }} opts
 * @returns {Promise<Row[]>}
 */
async function columns({ width, iconless = false }) {
	const instance = openPages();
	try {
		const page = await instance.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate((/** @type {boolean} */ iconless) => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props: { iconless } });
			flushSync();
		}, iconless);
		await page.waitForSelector('[role=menuitemcheckbox]');
		return await page.evaluate(() =>
			[...document.querySelectorAll('[role=menu] .menu-item')].map((row) => {
				const box = (/** @type {Element | null | undefined} */ el) => (el ? el.getBoundingClientRect() : null);
				const tick = row.querySelector('.menu-check svg');
				const icon = [...row.querySelectorAll('svg')].find((s) => s !== tick);
				return {
					label: row.textContent?.trim(),
					icon: box(icon)?.left ?? null,
					text: box(row.querySelector('.menu-label'))?.left ?? null,
					tick: box(tick)?.right ?? null,
					start: row.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(row).paddingInlineStart),
					end: row.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(row).paddingInlineEnd)
				};
			})
		);
	} finally {
		await instance.close();
	}
}

const distinct = (/** @type {(number | null)[]} */ xs) => [...new Set(xs.filter((x) => x !== null).map((x) => Math.round(Number(x))))];

for (const width of [390, 1280]) {
	test(`a menu that mixes rows with and without icons has one column each for icons, labels and ticks at ${width}px`, { skip }, async () => {
		const rows = await columns({ width });
		assert.equal(rows.length, 5);
		const [icon, text, tick] = [distinct(rows.map((r) => r.icon)), distinct(rows.map((r) => r.text)), distinct(rows.map((r) => r.tick))];
		assert.equal(rows.filter((r) => r.tick !== null).length, 4);
		assert.equal(tick.length, 1, `ticks at ${tick}`);
		assert.equal(text.length, 1, `labels at ${text}`);
		assert.equal(icon.length, 1, `icons at ${icon}`);
		assert.ok(icon[0] < text[0] && text[0] < tick[0]);
		assert.deepEqual(tick, distinct(rows.map((r) => r.end)), 'the tick ends where the padding of the row starts');
	});
}

test('a menu without any icon has its ticks at the trailing edge and no empty column', { skip }, async () => {
	const rows = await columns({ width: 390, iconless: true });
	assert.deepEqual(distinct(rows.map((r) => r.tick)), distinct(rows.map((r) => r.end)));
	assert.deepEqual(distinct(rows.map((r) => r.text)), distinct(rows.map((r) => r.start)));
});
