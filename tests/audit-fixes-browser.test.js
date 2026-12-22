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
		buildFixture('mount-audit-fixes.js'),
		...['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
	]);
	page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
	await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${css.join('\n')}</style></head><body></body></html>`);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	await settle();
});
after(() => browser?.close());

const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));

test('Pagination keeps its page numbers on one row in a flex row and a shrink-to-fit column', { skip }, async () => {
	for (const id of ['pager-end', 'pager-row', 'pager-stack', 'pager-grow']) {
		const got = await page.evaluate((/** @type {string} */ id) => {
			const nav = /** @type {HTMLElement} */ (document.querySelector(`#${id} nav`));
			const kids = Array.from(nav.children).filter((c) => /** @type {HTMLElement} */ (c).offsetWidth);
			const mids = kids.map((c) => { const r = c.getBoundingClientRect(); return r.top + r.height / 2; });
			const box = nav.getBoundingClientRect();
			return { pages: /** @type {HTMLElement} */ (nav.querySelector('.pages')).offsetWidth, spread: Math.max(...mids) - Math.min(...mids), inside: kids.every((c) => c.getBoundingClientRect().right <= box.right + 0.5), over: nav.scrollWidth - nav.clientWidth };
		}, id);
		assert.ok(got.pages > 100, `${id}: the numbers show (${got.pages}px)`);
		assert.ok(got.spread < 2, `${id}: one row (${got.spread})`);
		assert.ok(got.inside && got.over <= 0, `${id}: nothing spills`);
	}
});

test('Pagination falls back to its compact form where there is less room, without overflowing', { skip }, async () => {
	for (const id of ['pager-phone', 'pager-tight']) {
		const got = await page.evaluate((/** @type {string} */ id) => {
			const box = /** @type {HTMLElement} */ (document.getElementById(id)).getBoundingClientRect();
			const nav = /** @type {HTMLElement} */ (document.querySelector(`#${id} nav`));
			const r = nav.getBoundingClientRect();
			return { width: r.width, height: r.height, spill: r.right - box.right, compact: /** @type {HTMLElement} */ (nav.querySelector('.compact')).offsetWidth };
		}, id);
		assert.ok(got.width >= 170, `${id}: ${got.width}px`);
		assert.ok(got.compact > 0 && got.height < 60, `${id}: compact, on one row`);
		assert.ok(got.spill <= 0.5, `${id}: stays in its box (${got.spill})`);
	}
});

/** @param {string} id */
const group = (id) => page.evaluate((/** @type {string} */ id) => {
	const el = /** @type {HTMLElement} */ (document.querySelector(`#${id} [data-tsu="ButtonGroup"]`));
	const box = /** @type {HTMLElement} */ (document.getElementById(id)).getBoundingClientRect();
	const segs = /** @type {HTMLElement[]} */ (Array.from(el.children));
	return {
		cut: segs.map((s) => { const l = /** @type {HTMLElement} */ (s.querySelector('.btn-label')); return l.scrollWidth - l.clientWidth; }),
		labels: segs.map((s) => /** @type {HTMLElement | null} */ (s.querySelector('[data-label]'))?.offsetWidth ?? null),
		names: segs.map((s) => s.getAttribute('aria-label')),
		tops: new Set(segs.map((s) => Math.round(s.getBoundingClientRect().top))).size,
		spill: el.getBoundingClientRect().right - box.right
	};
}, id);

test('ButtonGroup drops to icons, or stacks without them, instead of cutting its labels', { skip }, async () => {
	const icons = await group('group-icons');
	assert.deepEqual(icons.labels, [0, 0, 0]);
	assert.deepEqual(icons.names, ['Launch now', 'Edit draft', 'Discard']);
	const text = await group('group-text');
	assert.equal(text.tops, 3, 'one segment per line');
	for (const g of [icons, text]) {
		assert.ok(g.cut.every((/** @type {number} */ c) => c <= 1), JSON.stringify(g.cut));
		assert.ok(g.spill <= 0.5);
	}
	const wide = await group('group-wide');
	assert.ok(wide.labels.every((/** @type {number} */ w) => w > 0) && wide.tops === 1, 'labels stay where they fit');
});

test('ButtonGroup brings the labels back once there is room, and "never" keeps them', { skip }, async () => {
	assert.ok((await group('group-never')).labels.every((/** @type {number} */ w) => w > 0));
	for (const id of ['group-icons', 'group-text']) {
		await page.evaluate((/** @type {string} */ id) => { /** @type {HTMLElement} */ (document.getElementById(id)).style.width = '60rem'; }, id);
		await settle();
		const got = await group(id);
		assert.equal(got.tops, 1);
		assert.ok(got.cut.every((/** @type {number} */ c) => c <= 1));
		assert.ok(got.labels.every((/** @type {number | null} */ w) => w === null || w > 0));
		await page.evaluate((/** @type {string} */ id) => { /** @type {HTMLElement} */ (document.getElementById(id)).style.width = '14rem'; }, id);
		await settle();
	}
	assert.deepEqual((await group('group-icons')).labels, [0, 0, 0]);
});

test('Toggle spaces an icon from the text after it and keeps a lone icon centred', { skip }, async () => {
	const got = await page.evaluate(() => Array.from(document.querySelectorAll('#toggles .toggle'), (t) => {
		const icon = /** @type {Element} */ (t.querySelector('.icon'));
		const i = icon.getBoundingClientRect();
		const box = t.getBoundingClientRect();
		const range = document.createRange();
		if (icon.nextSibling) range.setStartAfter(icon), range.setEndAfter(/** @type {Node} */ (icon.parentNode?.lastChild));
		return { gap: range.getBoundingClientRect().left - i.right, off: i.left - box.left - (box.right - i.right), margin: getComputedStyle(icon).marginInlineEnd };
	}));
	assert.ok(got[0].gap >= 4, `icon to text: ${got[0].gap}px`);
	assert.ok(Math.abs(got[1].off) < 0.5, `lone icon off centre by ${got[1].off}px`);
	assert.equal(got[2].margin, '0px');
});

test('scroll areas are labelled tab stops while they overflow, and only then', { skip }, async () => {
	const read = (/** @type {string} */ sel) => page.evaluate((/** @type {string} */ sel) => {
		const el = /** @type {HTMLElement} */ (document.querySelector(sel));
		return [el.getAttribute('tabindex'), el.getAttribute('role'), el.getAttribute('aria-label')];
	}, sel);
	assert.deepEqual(await read('#code .cb-body'), ['0', 'group', 'ts']);
	assert.deepEqual(await read('#code-fits .cb-body'), [null, null, null]);
	assert.deepEqual(await read('#prose pre'), ['0', 'group', 'Code']);
	assert.deepEqual(await read('#prose table'), ['0', null, 'Table']);
	assert.deepEqual(await read('#ptr .ptr'), ['0', 'group', 'Scrollable content']);
	assert.deepEqual(await read('#feed .feed'), ['0', 'group', 'Messages']);
	assert.deepEqual(await read('#table .dt-scroll'), ['0', 'group', 'Table']);
	await page.evaluate(() => { /** @type {HTMLElement} */ (document.getElementById('code')).style.width = '70rem'; });
	await settle();
	assert.deepEqual(await read('#code .cb-body'), [null, null, null]);
});
