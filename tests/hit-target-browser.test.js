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

const styles = (
	await Promise.all(
		['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
	)
).join('\n');

const TARGETS = {
	inline: '#inline',
	link: '#link',
	bare: '.pop-trigger.bare',
	badge: '#badge .action',
	switch: '.switch',
	checkbox: '.checkbox',
	sm: '#sm',
	toggle: '#toggle'
};

/** @param {{ coarse: boolean }} opts */
async function measure({ coarse }) {
	const bundle = await buildFixture('mount-hit-target.js');
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 600, height: 900 }, ...(coarse ? { hasTouch: true, isMobile: true } : {}) });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		return await page.evaluate(
			(/** @type {[Record<string, string>, boolean]} */ [targets, coarse]) => {
				/** @type {Record<string, { h: number, top: boolean, bottom: boolean, coarse: boolean, band?: number }>} */
				const out = {};
				for (const [name, sel] of Object.entries(targets)) {
					const el = /** @type {HTMLElement} */ (document.querySelector(sel));
					const r = el.getBoundingClientRect();
					const cx = r.left + r.width / 2;
					const cy = r.top + r.height / 2;
					const hits = (/** @type {number} */ y) => el.contains(document.elementFromPoint(cx, y));
					const reach = coarse ? r.height / 2 + 4 : 11;
					out[name] = { h: Math.round(r.height * 10) / 10, top: hits(cy - reach), bottom: hits(cy + reach), coarse: matchMedia('(pointer: coarse)').matches };
					if (coarse) {
						let band = 0;
						for (let y = r.top - 12; y <= r.bottom + 12; y += 0.5) if (hits(y)) band += 0.5;
						out[name].band = band;
					}
				}
				return out;
			},
			/** @type {const} */ ([TARGETS, coarse])
		);
	} finally {
		await instance.close();
	}
}

test('on a fine pointer every small control answers clicks across a 24px-tall band', { skip }, async () => {
	const report = await measure({ coarse: false });
	assert.ok(Object.values(report).filter((v) => v.h < 24).length >= 3, `fixture renders undersized boxes: ${JSON.stringify(report)}`);
	for (const [name, v] of Object.entries(report)) assert.ok(!v.coarse && v.top && v.bottom, `${name} ${JSON.stringify(v)}`);
});

test('on a coarse pointer the same controls grow their hit area past each block edge, capped at half the coarse row gap', { skip }, async () => {
	const report = await measure({ coarse: true });
	for (const [name, v] of Object.entries(report)) {
		assert.ok(v.coarse && v.top && v.bottom, `${name} answers inside the capped slab ${JSON.stringify(v)}`);
		const band = /** @type {number} */ (v.band);
		assert.ok(band >= 24, `${name} answers across at least 24px ${JSON.stringify(v)}`);
		assert.ok(band <= v.h + 13, `${name} slab stops at half the coarse row gap ${JSON.stringify(v)}`);
	}
	for (const name of ['sm', 'toggle']) {
		assert.equal(report[name].h, 32, `${name} keeps its compact box`);
		assert.ok(/** @type {number} */ (report[name].band) >= 44, `a bordered 32px ${name} reaches 44px ${JSON.stringify(report[name])}`);
	}
});
