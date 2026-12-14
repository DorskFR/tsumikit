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
const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-kit-zero.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/**
 * Mounts one fixture case and runs `probe` in the page right after mount, before any ResizeObserver callback,
 * so a result that depends on the narrow layout proves the CSS gives it on the first paint.
 * @template T
 * @param {string} which
 * @param {{ width: number, coarse?: boolean }} viewport
 * @param {(page: any) => Promise<T>} probe
 * @returns {Promise<T>}
 */
async function withFixture(which, { width, coarse = false }, probe) {
	const instance = await browser.launch();
	try {
		const context = await instance.newContext({ viewport: { width, height: 800 }, hasTouch: coarse, isMobile: coarse });
		const page = await context.newPage();
		await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate((/** @type {string} */ w) => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props: { which: w } });
			flushSync();
		}, which);
		return await probe(page);
	} finally {
		await instance.close();
	}
}

test('a truncating Badge clips only its label: the remove slab still takes taps above the ×', { skip }, async () => {
	const got = await withFixture('badge', { width: 390, coarse: true }, (page) =>
		page.evaluate(() => {
			const badge = /** @type {HTMLElement} */ (document.querySelector('#badge .badge'));
			const action = /** @type {HTMLElement} */ (badge.querySelector('.action'));
			const r = action.getBoundingClientRect();
			const above = document.elementFromPoint(r.left + r.width / 2, r.top - 3);
			const label = /** @type {HTMLElement} */ (badge.querySelector('.clip'));
			return {
				overflow: getComputedStyle(badge).overflow,
				hitAbove: above === action,
				labelClips: getComputedStyle(label).overflow === 'hidden' && label.scrollWidth > label.clientWidth
			};
		})
	);
	assert.equal(got.overflow, 'visible');
	assert.ok(got.hitAbove, 'the slab above the × answers the tap');
	assert.ok(got.labelClips, 'the long label still ends in an ellipsis');
});

test('FilterInput clear button is as tall as the field and keeps a touch slab', { skip }, async () => {
	const got = await withFixture('filter', { width: 390, coarse: true }, (page) =>
		page.evaluate(() =>
			['#filter', '#filter-sm'].map((id) => {
				const root = /** @type {HTMLElement} */ (document.querySelector(id));
				const box = (/** @type {string} */ s) => /** @type {HTMLElement} */ (root.querySelector(s)).getBoundingClientRect();
				const [input, clear, bar] = [box('.fi__input'), box('.fi__clear'), box('.fi__bar')];
				const before = getComputedStyle(/** @type {HTMLElement} */ (root.querySelector('.fi__clear')), '::before');
				const slab = clear.height - Number.parseFloat(before.top) - Number.parseFloat(before.bottom);
				return { input: input.height, clear: clear.height, bar: bar.height, slab };
			})
		)
	);
	for (const g of got) {
		assert.equal(g.clear, g.input, `clear and field share one height ${JSON.stringify(g)}`);
		assert.equal(g.input, g.bar, `the field fills the bar ${JSON.stringify(g)}`);
		assert.ok(g.slab >= 44, `touch slab reaches 44px ${JSON.stringify(g)}`);
	}
});

test('on touch, an InputGroup adornment never takes taps meant for the field beside it', { skip }, async () => {
	const got = await withFixture('group', { width: 390, coarse: true }, (page) =>
		page.evaluate(() => {
			const button = /** @type {HTMLElement} */ (document.querySelector('#group .ig-trailing .btn'));
			const input = document.querySelector('#group input');
			const r = button.getBoundingClientRect();
			const hit = document.elementFromPoint(r.left - 2, r.top + r.height / 2);
			const outside = document.elementFromPoint(r.left + r.width / 2, r.bottom + 3);
			return { field: hit === input, below: outside === button };
		})
	);
	assert.ok(got.field, 'two pixels before the button is still the field');
	assert.equal(got.below, false, 'no slab hangs under the group');
});

test('Input and Textarea focus draws a real 2px accent outline', { skip }, async () => {
	const got = await withFixture('focus', { width: 1024 }, async (page) => {
		await page.keyboard.press('Tab');
		const input = await page.evaluate(() => {
			const s = getComputedStyle(/** @type {HTMLElement} */ (document.activeElement));
			return { id: document.activeElement?.id, style: s.outlineStyle, width: s.outlineWidth };
		});
		await page.keyboard.press('Tab');
		const area = await page.evaluate(() => {
			const s = getComputedStyle(/** @type {HTMLElement} */ (document.activeElement));
			return { id: document.activeElement?.id, style: s.outlineStyle, width: s.outlineWidth };
		});
		return [input, area];
	});
	assert.deepEqual(got, [
		{ id: 'field', style: 'solid', width: '2px' },
		{ id: 'area', style: 'solid', width: '2px' }
	]);
});

test('MasterDetail shows one pane on a phone from the first paint, both on a desktop, and the same after hydration', { skip }, async () => {
	for (const width of [320, 390, 1440]) {
		const got = await withFixture('master', { width }, async (page) => {
			const read = () =>
				page.evaluate(() => {
					const shown = (/** @type {string} */ s) => !!document.querySelector(s)?.getClientRects().length;
					return { list: shown('#list-text'), empty: shown('#empty-text'), back: shown('.md-back'), listW: Math.round(/** @type {HTMLElement} */ (document.querySelector('.md-list')).getBoundingClientRect().width), boxW: Math.round(/** @type {HTMLElement} */ (document.querySelector('.md')).getBoundingClientRect().width) };
				});
			const first = await read();
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			return { first, settled: await read() };
		});
		const narrow = width < 768;
		assert.deepEqual(got.first, got.settled, `${width}: no shift on hydration`);
		assert.equal(got.first.list, true, `${width}: list shown`);
		assert.equal(got.first.empty, !narrow, `${width}: detail column only on wide boxes`);
		assert.equal(got.first.back, false, `${width}: no back button without a selection`);
		if (narrow) assert.equal(got.first.listW, got.first.boxW, `${width}: the list takes the whole width`);
	}
});

test('Toolbar collapses its overflow children from the first paint below collapseBelow', { skip }, async () => {
	for (const width of [320, 1024]) {
		const got = await withFixture('toolbar', { width }, (page) =>
			page.evaluate(() => {
				const shown = (/** @type {string} */ s) => !!document.querySelector(s)?.getClientRects().length;
				return { hide: shown('#hide'), more: shown('.tb-more > *'), keep: shown('#keep') };
			})
		);
		const narrow = width < 544;
		assert.deepEqual(got, { hide: !narrow, more: narrow, keep: true }, String(width));
	}
});

test('DataTable responsive="stack" lays rows out as cards from the first paint', { skip }, async () => {
	for (const width of [360, 1024]) {
		const display = await withFixture('table', { width }, (page) =>
			page.evaluate(() => getComputedStyle(/** @type {HTMLElement} */ (document.querySelector('tbody tr'))).display)
		);
		assert.equal(display, width < 768 ? 'flex' : 'table-row', String(width));
	}
});

test('EmptyState inside PageShell adds no inline inset of its own', { skip }, async () => {
	const inset = await withFixture('empty', { width: 1440 }, (page) =>
		page.evaluate(() => {
			const shell = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="PageShell"] > .ps-column')).getBoundingClientRect();
			const empty = /** @type {HTMLElement} */ (document.querySelector('.empty'));
			const s = getComputedStyle(empty);
			return Math.round(empty.getBoundingClientRect().left - shell.left + Number.parseFloat(s.paddingLeft));
		})
	);
	assert.ok(inset <= 48, `inset ${inset}px`);
});
