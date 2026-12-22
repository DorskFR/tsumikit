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

test('a Metric value too wide for its tile breaks only at group separators and the unit wraps under it', { skip }, async () => {
	const { page, close } = await open('MetricWrapMount.js');
	try {
		const got = await page.evaluate(() => {
			const tile = /** @type {HTMLElement} */ (document.querySelector('#tile [data-tsu="Metric"], #tile .metric'));
			const num = /** @type {HTMLElement} */ (tile.querySelector('.metric-num'));
			const range = document.createRange();
			const text = /** @type {Text[]} */ ([...num.childNodes].filter((n) => n.nodeType === 3));
			const lines = new Map();
			for (const t of text) {
				for (let i = 0; i < t.length; i++) {
					range.setStart(t, i);
					range.setEnd(t, i + 1);
					const top = Math.round(range.getBoundingClientRect().top);
					lines.set(top, (lines.get(top) ?? '') + t.data[i]);
				}
			}
			const unit = /** @type {HTMLElement} */ (tile.querySelector('.metric-unit')).getBoundingClientRect();
			const head = /** @type {HTMLElement} */ (document.querySelector('#head .metric'));
			const chip = /** @type {HTMLElement} */ (head.querySelector('.metric-chip')).getBoundingClientRect();
			const card = head.getBoundingClientRect();
			return {
				lines: [...lines.values()],
				numRight: num.getBoundingClientRect().right,
				tileRight: tile.getBoundingClientRect().right,
				unitBelow: unit.top >= num.getBoundingClientRect().bottom - 1,
				chipInside: chip.right <= card.right + 0.5
			};
		});
		assert.ok(got.lines.length > 1, JSON.stringify(got));
		for (const line of got.lines.slice(0, -1)) assert.match(line, /,$/, `breaks after a separator: ${JSON.stringify(got.lines)}`);
		assert.ok(got.numRight <= got.tileRight + 0.5, `the number stays in its tile ${JSON.stringify(got)}`);
		assert.ok(got.unitBelow, `the unit wraps under the number ${JSON.stringify(got)}`);
		assert.ok(got.chipInside, `the icon chip stays inside a narrow tile with doubled text ${JSON.stringify(got)}`);
	} finally {
		await close();
	}
});

test('a clickable Metric keeps its label and sub-line at the start, with the value', { skip }, async () => {
	const { page, close } = await open('MetricWrapMount.js');
	try {
		const got = await page.evaluate(() => {
			const tile = /** @type {HTMLElement} */ (document.querySelector('#tap .metric'));
			const lefts = ['.metric-label', '.metric-num', '.metric-sub'].map((sel) => {
				const range = document.createRange();
				range.selectNodeContents(/** @type {HTMLElement} */ (tile.querySelector(sel)));
				return range.getBoundingClientRect().left;
			});
			return { tag: tile.tagName, lefts };
		});
		assert.equal(got.tag, 'BUTTON');
		assert.ok(Math.max(...got.lefts) - Math.min(...got.lefts) < 1, JSON.stringify(got.lefts));
	} finally {
		await close();
	}
});
