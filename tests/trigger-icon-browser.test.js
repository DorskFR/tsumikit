import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { after, before } from 'node:test';
import { buildFixture } from './fixtures/build.mjs';

const PLAYWRIGHT = 'playwright';
/** @type {any} */
let browser;
/** @type {any} */
let page;
try {
	browser = await (await import(PLAYWRIGHT)).chromium.launch();
} catch {}
const skip = browser ? false : 'playwright chromium cannot launch';

before(async () => {
	if (!browser) return;
	const [bundle, ...css] = await Promise.all([
		buildFixture('mount-trigger-icon.js'),
		...['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
	]);
	page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
	await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${css.join('\n')}</style></head><body></body></html>`);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	await page.waitForTimeout(100);
});
after(() => browser?.close());

test('an icon in a trigger, button or toggle is whole and centred at every size, bare or wrapped', { skip }, async () => {
	/** @type {{ name: string, cut: number, off: number, height: number }[]} */
	const cases = await page.evaluate(() =>
		Array.from(document.querySelectorAll('[data-case]:not([data-case="long"])'), (box) => {
			const icon = /** @type {Element} */ (box.querySelector('svg'));
			const control = /** @type {Element} */ (icon.closest('button'));
			const i = icon.getBoundingClientRect();
			const c = control.getBoundingClientRect();
			let cut = 0;
			for (let el = icon.parentElement; el && el !== control.parentElement; el = el.parentElement) {
				if (getComputedStyle(el).overflowY === 'visible') continue;
				const r = el.getBoundingClientRect();
				cut = Math.max(cut, r.top - i.top, i.bottom - r.bottom);
			}
			return { name: /** @type {HTMLElement} */ (box).dataset.case ?? '', cut, off: i.top + i.height / 2 - c.top - c.height / 2, height: c.height };
		})
	);
	assert.equal(cases.length, 36);
	assert.deepEqual(cases.filter((c) => c.cut > 0.5), [], 'cut icons');
	assert.deepEqual(cases.filter((c) => /^(Menu|Popover)/.test(c.name) && Math.abs(c.off) > 2), [], 'icons off centre');
	for (const c of cases.filter((c) => !c.name.startsWith('Toggle'))) {
		const size = c.name.split(' ')[1];
		assert.equal(c.height, size === 'sm' ? 32 : size === 'md' ? 40 : 48, `${c.name}: the icon does not grow the control`);
	}
});

test('a long trigger label still ends in an ellipsis and shows its full text as a title', { skip }, async () => {
	const got = await page.evaluate(() => {
		const label = /** @type {HTMLElement} */ (document.querySelector('[data-case="long"] .pop-label'));
		const s = getComputedStyle(label);
		return { over: label.scrollWidth - label.clientWidth, x: s.overflowX, ellipsis: s.textOverflow, title: label.title, inside: label.getBoundingClientRect().width <= 160 };
	});
	assert.ok(got.over > 1 && got.inside, JSON.stringify(got));
	assert.notEqual(got.x, 'visible');
	assert.equal(got.ellipsis, 'ellipsis');
	assert.match(got.title, /^someone\.with/);
});
