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
		buildFixture('mount-button-row.js'),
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

/** @param {string} id */
const measure = (id) =>
	page.evaluate((/** @type {string} */ id) => {
		const button = /** @type {HTMLElement} */ (document.getElementById(id));
		const box = (/** @type {Element} */ el) => {
			const r = el.getBoundingClientRect();
			return { left: r.left, right: r.right, middle: r.top + r.height / 2 };
		};
		const title = /** @type {HTMLElement} */ (button.querySelector('.title'));
		return {
			button: box(button),
			padding: Number.parseFloat(getComputedStyle(button).paddingRight),
			icon: box(/** @type {Element} */ (button.querySelector('.icon'))),
			title: { ...box(title), cut: title.scrollWidth > title.clientWidth },
			count: box(/** @type {Element} */ (button.querySelector('.count')))
		};
	}, id);

test('a button with a title and a count is a row: the title shrinks, the count stays at the end', { skip }, async () => {
	for (const [id, cut] of /** @type {const} */ ([['row', true], ['short', false]])) {
		const m = await measure(id);
		assert.equal(m.title.cut, cut, `${id}: title cut`);
		assert.ok(m.button.right - m.padding - m.count.right < 2, `${id}: the count ends the row`);
		assert.ok(Math.abs(m.title.left - m.icon.right - 12) < 1, `${id}: the button's gap after the icon`);
		assert.ok(Math.abs(m.count.left - m.title.right - 12) < 1, `${id}: the button's gap before the count`);
		for (const part of [m.icon, m.title, m.count]) assert.ok(Math.abs(part.middle - m.button.middle) < 1.5, `${id}: centred`);
	}
});

test('a menu trigger with an icon, a label and a count is the same row', { skip }, async () => {
	const m = await measure('trigger');
	assert.ok(m.button.right - m.padding - m.count.right < 2, 'the count ends the row');
	assert.ok(Math.abs(m.title.left - m.icon.right - 12) < 1, "the trigger's gap after the icon");
	for (const part of [m.icon, m.title, m.count]) assert.ok(Math.abs(part.middle - m.button.middle) < 1.5, 'centred');
});

test('an icon with text is still one line that ends in an ellipsis', { skip }, async () => {
	const single = await page.evaluate(() => {
		const label = /** @type {HTMLElement} */ (document.querySelector('#single .btn-label'));
		return { display: getComputedStyle(label).display, cut: label.scrollWidth > label.clientWidth };
	});
	assert.deepEqual(single, { display: 'block', cut: true });
});

test('a row button is no wider than its content', { skip }, async () => {
	const { width, content } = await page.evaluate(() => {
		const button = /** @type {HTMLElement} */ (document.getElementById('inline'));
		const [a, b] = Array.from(button.querySelectorAll('.btn-label > span'), (el) => el.getBoundingClientRect());
		return { width: button.getBoundingClientRect().width, content: b.right - a.left };
	});
	assert.ok(width - content < 40, `${width} for ${content}`);
});
