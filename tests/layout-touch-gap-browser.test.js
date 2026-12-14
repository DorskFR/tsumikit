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

/** @param {any} instance @param {boolean} touch */
async function measure(instance, touch) {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-touch-gap.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const page = await instance.newPage({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch });
	await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`);
	await page.addScriptTag({ content: bundle });
	const out = await page.evaluate(() => {
		const { mount, flushSync, TouchGapFixture } = /** @type {any} */ (globalThis).__fixture;
		mount(TouchGapFixture, { target: document.body });
		flushSync();
		/** @param {string} probe */
		const gaps = (probe) => {
			const rects = [...document.querySelectorAll(`[data-probe="${probe}"] :is(.toolbar, .cluster-c) > :is(button, a)`)].map((el) => el.getBoundingClientRect());
			const out = { x: Infinity, y: Infinity };
			for (const a of rects)
				for (const b of rects) {
					if (a === b) continue;
					if (b.left >= a.right && Math.abs(a.top - b.top) < 1) out.x = Math.min(out.x, b.left - a.right);
					if (b.top >= a.bottom) out.y = Math.min(out.y, b.top - a.bottom);
				}
			if (rects.length < 2) throw new Error(`${probe}: ${rects.length} controls found`);
			return out;
		};
		const items = [...document.querySelectorAll('[data-probe="nav"] .nav-item')];
		const marker = getComputedStyle(items[0], '::before');
		const box = items[0].getBoundingClientRect();
		return {
			coarse: matchMedia('(pointer: coarse)').matches,
			toolbar: gaps('toolbar'),
			cluster: gaps('cluster'),
			wide: gaps('wide'),
			marker: { transform: marker.transform, height: Number.parseFloat(marker.height), item: box.height }
		};
	});
	await page.close();
	return out;
}

test('on coarse pointers compact controls in a Toolbar or a wrapped Cluster sit at least 12px apart', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const touch = await measure(instance, true);
		assert.equal(touch.coarse, true);
		assert.ok(touch.toolbar.x >= 12, `toolbar gap ${touch.toolbar.x}px`);
		assert.ok(touch.cluster.x >= 12, `cluster column gap ${touch.cluster.x}px`);
		assert.ok(touch.cluster.y >= 12 && touch.cluster.y < Infinity, `cluster row gap ${touch.cluster.y}px`);
		assert.equal(touch.wide.x, 24, 'a larger declared gap wins');

		const mouse = await measure(instance, false);
		assert.equal(mouse.coarse, false);
		assert.equal(mouse.toolbar.x, 4, 'compact toolbar keeps its gap on fine pointers');
		assert.equal(mouse.cluster.x, 4, 'cluster keeps its declared gap on fine pointers');
	} finally {
		await instance.close();
	}
});

test('the active NavItem marker is laid out inside the item without a transform', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const { marker } = await measure(instance, true);
		assert.equal(marker.transform, 'none');
		assert.ok(Math.abs(marker.height - marker.item * 0.6) < 1, `marker ${marker.height}px of ${marker.item}px`);
	} finally {
		await instance.close();
	}
});
