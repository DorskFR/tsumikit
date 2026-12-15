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
			buildFixture('mount-sm-touch.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/**
 * @template T
 * @param {boolean} coarse
 * @param {(page: any) => Promise<T>} probe
 * @returns {Promise<T>}
 */
async function withFixture(coarse, probe) {
	const instance = await browser.launch();
	try {
		const context = await instance.newContext({ viewport: { width: 390, height: 844 }, hasTouch: coarse, isMobile: coarse });
		const page = await context.newPage();
		await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		return await probe(page);
	} finally {
		await instance.close();
	}
}

/** Visual heights of the sm row and the box plus hit spans (the run of pixels whose hit test lands on the control) of each sm control. */
const measure = (/** @type {any} */ page) =>
	page.evaluate(() => {
		const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
		/** @param {HTMLElement} el @param {(hit: Element) => boolean} owns */
		const span = (el, owns) => {
			const r = el.getBoundingClientRect();
			const cx = r.left + r.width / 2;
			const cy = r.top + r.height / 2;
			const xs = [];
			const ys = [];
			for (let x = Math.floor(r.left) - 20; x <= r.right + 20; x++) {
				const hit = document.elementFromPoint(x, cy);
				if (hit && owns(hit)) xs.push(x);
			}
			for (let y = Math.floor(r.top) - 20; y <= r.bottom + 20; y++) {
				const hit = document.elementFromPoint(cx, y);
				if (hit && owns(hit)) ys.push(y);
			}
			return {
				left: Math.round(r.left - xs[0]),
				right: Math.round(/** @type {number} */ (xs.at(-1)) + 1 - r.right),
				width: xs.length,
				height: ys.length
			};
		};
		const trigger = (/** @type {string} */ id) => {
			const t = q(`#${id} .pop-trigger`);
			return span(t, (hit) => hit.closest('.pop-trigger') === t);
		};
		const input = q('#row input');
		const select = q('#select select');
		const box = (/** @type {Element} */ el) => el.getBoundingClientRect();
		const [before, between, after] = [...document.querySelectorAll('#tight > *:not(.pop-panel)')].map(box);
		const next = /** @type {HTMLElement} */ (document.querySelectorAll('#tight .btn')[1]);
		return {
			heights: ['#row input', '#row [role=radiogroup]', '#row .btn'].map((s) =>
				Math.round(q(s).getBoundingClientRect().height)
			),
			input: span(input, (hit) => hit === input || hit === input.parentElement),
			select: { box: Math.round(select.getBoundingClientRect().height), hit: span(select, (hit) => hit === select || hit === select.parentElement).height },
			alone: trigger('alone'),
			lead: trigger('lead'),
			cell: trigger('cell'),
			tight: trigger('tight'),
			tightGaps: [Math.round(between.left - before.right), Math.round(after.left - between.right)],
			nextKeepsItsSlab: document.elementFromPoint(after.left - 1, after.top + after.height / 2)?.closest('.btn') === next
		};
	});

test('on touch, an sm Input stays 32px in a row of sm controls and answers taps over 44px', { skip }, async () => {
	const got = await withFixture(true, async (page) => {
		const m = await measure(page);
		const input = page.locator('#row input');
		const r = await input.boundingBox();
		await page.touchscreen.tap(r.x + r.width / 2, r.y - 5);
		return { ...m, focused: await input.evaluate((/** @type {Element} */ el) => el === document.activeElement) };
	});
	assert.deepEqual(got.heights, [32, 32, 32]);
	assert.deepEqual({ height: got.input.height, width: got.input.width >= 190, focused: got.focused }, { height: 44, width: true, focused: true });
	assert.deepEqual(got.select, { box: 32, hit: 44 }, 'an sm Select matches: 32px box, 44px hit area');
});

test('with a fine pointer, an sm Input is a plain 32px field with no extra hit area', { skip }, async () => {
	const got = await withFixture(false, measure);
	assert.deepEqual(got.heights, [32, 32, 32]);
	assert.equal(got.input.height, 32);
	assert.deepEqual(got.select, { box: 32, hit: 32 });
});

test('on touch, an sm Menu trigger grows to 44px where it has room and never into a neighbour', { skip }, async () => {
	const got = await withFixture(true, measure);
	assert.deepEqual(got.alone, { left: 6, right: 6, width: 44, height: 44 }, 'no neighbour: full 44px');
	assert.deepEqual({ left: got.lead.left, right: got.lead.right }, { left: 6, right: 0 }, 'a neighbour after it: no growth towards it');
	assert.deepEqual(got.tightGaps, [4, 4]);
	assert.ok(got.tight.left <= got.tightGaps[0] && got.tight.right === 0, `tight row stays inside its gaps ${JSON.stringify(got.tight)}`);
	assert.equal(got.tight.height, 44);
	assert.equal(got.nextKeepsItsSlab, true, 'the next button still owns its own slab');
	assert.ok(got.cell.left <= 4 && got.cell.right <= 1, `a block trigger alone in a composite cell keeps the caps ${JSON.stringify(got.cell)}`);
});

test('with a fine pointer, an sm Menu trigger keeps its 32px box as its hit area', { skip }, async () => {
	const got = await withFixture(false, measure);
	assert.deepEqual(got.alone, { left: 0, right: 0, width: 32, height: 32 });
});
