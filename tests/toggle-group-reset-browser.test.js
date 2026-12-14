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

const CONSUMER_RESET = `
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
button { padding: 0; border: 0; background: none; text-align: inherit; font: inherit; }
.app .row button { padding: 0; }
.app .row { display: flex; align-items: center; gap: 4px; width: 320px; }
.app .grid { display: grid; grid-template-columns: 1fr; width: 360px; }
`;

/**
 * @typedef {{ pl: number, pr: number, width: number, textInset: number }} Chip
 */

test('ToggleGroup chips keep their inline padding and equal widths under consumer button resets', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-toggle-group-reset.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 844 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style><style>${CONSUMER_RESET}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await page.waitForSelector('#panel [data-tsu="Toggle"]');
		const got = await page.evaluate(() => {
			const px = (/** @type {string} */ v) => Number.parseFloat(v);
			const probe = document.createElement('div');
			document.body.append(probe);
			const token = (/** @type {string} */ name) => {
				probe.style.paddingLeft = `var(${name})`;
				return px(getComputedStyle(probe).paddingLeft);
			};
			/** @param {HTMLElement} b */
			const chip = (b) => {
				const cs = getComputedStyle(b);
				const range = document.createRange();
				range.selectNodeContents(b);
				return {
					pl: px(cs.paddingLeft),
					pr: px(cs.paddingRight),
					width: b.getBoundingClientRect().width,
					textInset: range.getBoundingClientRect().left - b.getBoundingClientRect().left
				};
			};
			const group = (/** @type {string} */ id) =>
				Array.from(
					/** @type {HTMLElement} */ (document.getElementById(id)).querySelectorAll('[data-tsu="Toggle"]'),
					(b) => chip(/** @type {HTMLElement} */ (b))
				);
			return {
				sm: token('--control-px-sm'),
				md: token('--control-px-md'),
				raw: chip(/** @type {HTMLElement} */ (document.querySelector('.raw'))),
				flex: group('flex'),
				grid: group('grid'),
				panel: group('panel'),
				groups: Array.from(document.querySelectorAll('[data-tsu="ToggleGroup"]'), (g) => [
					g.getAttribute('role'),
					g.getAttribute('aria-label')
				])
			};
		});

		assert.equal(got.raw.pl, 0, 'the consumer reset strips a raw button');
		assert.ok(got.sm > 0 && got.md > got.sm, JSON.stringify(got));
		/** @type {[string, Chip[], number][]} */
		const cases = [
			['flex row', got.flex, got.sm],
			['grid cell', got.grid, got.md],
			['popover panel', got.panel, got.sm]
		];
		for (const [where, chips, pad] of cases) {
			assert.equal(chips.length, 2, where);
			for (const c of chips) {
				assert.equal(c.pl, pad, `${where}: left padding ${JSON.stringify(c)}`);
				assert.equal(c.pr, pad, `${where}: right padding ${JSON.stringify(c)}`);
				assert.ok(c.textInset >= pad, `${where}: text clears the edge ${JSON.stringify(c)}`);
			}
			assert.ok(Math.abs(chips[0].width - chips[1].width) < 1, `${where}: equal widths ${JSON.stringify(chips)}`);
		}
		assert.deepEqual(got.groups, [
			['group', 'Quick actions'],
			['group', 'Quick actions'],
			['group', 'Quick actions']
		]);
	} finally {
		await instance.close();
	}
});
