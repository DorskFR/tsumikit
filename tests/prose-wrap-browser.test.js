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

test('a wrapped code block never scrolls sideways; the default still does', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-prose-wrap.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 1200, height: 800 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		const got = await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
			const pre = (/** @type {string} */ id) => {
				const el = /** @type {HTMLElement} */ (document.querySelector(`#${id} pre`));
				const box = /** @type {HTMLElement} */ (document.getElementById(id));
				return {
					spill: el.scrollWidth - el.clientWidth,
					overflowX: getComputedStyle(el).overflowX,
					right: el.getBoundingClientRect().right - box.getBoundingClientRect().right
				};
			};
			return { scroll: pre('scroll'), wrap: pre('wrap') };
		});
		assert.ok(got.scroll.spill > 0, 'the default keeps long lines on one scrolling row');
		assert.equal(got.scroll.overflowX, 'auto');
		assert.ok(got.wrap.spill <= 0, `wrap leaves nothing to scroll (${got.wrap.spill})`);
		assert.notEqual(got.wrap.overflowX, 'auto');
		assert.ok(got.wrap.right <= 0.5, 'the wrapped block stays inside its container');
	} finally {
		await instance.close();
	}
});
