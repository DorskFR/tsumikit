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
	await Promise.all(['tokens', 'themes', 'reset'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')))
).join('\n');

/** @param {(page: any) => Promise<void>} run */
async function withPage(run, { coarse = false } = {}) {
	const bundle = await buildFixture('ButtonLabelMount.svelte.js');
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 320, height: 900 }, ...(coarse ? { hasTouch: true, isMobile: true } : {}) });
		await page.setContent(`<!doctype html><html data-theme="light" lang="en"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const w = /** @type {any} */ (globalThis);
			w.__props = w.__fixture.props({ loading: false });
			w.__fixture.mount(w.__fixture.Fixture, { target: document.body, props: w.__props });
			w.__fixture.flushSync();
		});
		await page.waitForTimeout(50);
		await run(page);
	} finally {
		await instance.close();
	}
}

/** @param {any} page @param {string} id */
const label = (page, id) =>
	page.evaluate((/** @type {string} */ id) => {
		const btn = /** @type {HTMLElement} */ (document.getElementById(id));
		const text = /** @type {HTMLElement} */ (btn.querySelector('.btn-label'));
		const words = [...text.childNodes].filter((n) => n.nodeType === 3 && n.textContent?.trim());
		const tops = new Set(
			words.flatMap((n) => {
				const range = document.createRange();
				range.selectNodeContents(n);
				return [...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.bottom));
			})
		);
		return {
			lines: tops.size,
			cut: text.scrollWidth > text.clientWidth,
			ellipsis: getComputedStyle(text).textOverflow,
			title: btn.getAttribute('title'),
			name: btn.textContent?.trim(),
			fits: btn.getBoundingClientRect().right <= 320
		};
	}, id);

test('long English and Japanese button labels stay on one line, truncate, and keep the full label', { skip }, async () => {
	await withPage(async (page) => {
		for (const id of ['en', 'ja', 'icon']) {
			const l = await label(page, id);
			assert.equal(l.lines, 1, `${id} one line`);
			assert.equal(l.cut, true, `${id} truncated`);
			assert.equal(l.ellipsis, 'ellipsis', id);
			assert.ok(l.fits, `${id} stays inside 320px`);
			assert.ok(l.name && l.name.length > 20, `${id} accessible name keeps the full text`);
		}
		assert.equal((await label(page, 'en')).title, 'Export every selected conversation to the shared archive folder');
		assert.equal((await label(page, 'ja')).title, '選択したすべての会話を共有アーカイブフォルダーに書き出す');
		assert.equal((await label(page, 'icon')).title, 'Own title', 'a consumer title wins');
		const flex = await label(page, 'flex');
		assert.equal(flex.cut, true, 'a button in a cramped flex row shrinks and truncates instead of overflowing');
		const room = await page.evaluate(() => {
			const row = /** @type {HTMLElement} */ (document.querySelector('.narrow')).getBoundingClientRect();
			const keep = /** @type {HTMLElement} */ (document.getElementById('keep')).getBoundingClientRect();
			return keep.right <= row.right + 0.5;
		});
		assert.ok(room, 'the row keeps its pinned neighbour inside');
		const short = await label(page, 'short');
		assert.deepEqual([short.cut, short.title], [false, null], 'an uncut label gets no title');
	});
});

test('a leading icon keeps its gap from the label', { skip }, async () => {
	await withPage(async (page) => {
		const gap = await page.evaluate(() => {
			const btn = /** @type {HTMLElement} */ (document.getElementById('lead'));
			const icon = /** @type {Element} */ (btn.querySelector('.icon'));
			const range = document.createRange();
			const words = [.../** @type {HTMLElement} */ (btn.querySelector('.btn-label')).childNodes].find((n) => n.nodeType === 3 && n.textContent?.trim());
			range.selectNodeContents(/** @type {Node} */ (words));
			return range.getBoundingClientRect().left - icon.getBoundingClientRect().right;
		});
		assert.ok(gap >= 7.5 && gap <= 8.5, `gap ${gap}`);
	});
});

test('loading does not change the button width', { skip }, async () => {
	await withPage(async (page) => {
		const width = () => page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('busy')).getBoundingClientRect().width);
		const before = await width();
		await page.evaluate(() => {
			const w = /** @type {any} */ (globalThis);
			w.__props.loading = true;
			w.__fixture.flushSync();
		});
		await page.waitForTimeout(400);
		assert.equal(await width(), before);
	});
});

for (const coarse of [false, true])
	test(`${coarse ? 'on coarse pointers Input and Select' : 'Button, IconButton, Input and Select'} share one height per size`, { skip }, async () => {
		await withPage(
			async (page) => {
				const rows = await page.evaluate((/** @type {boolean} */ coarse) =>
					[...document.querySelectorAll('.row')].map((row) => ({
						size: /** @type {HTMLElement} */ (row).dataset.size,
						heights: [...row.children].filter((c) => !coarse || !c.matches('[data-tsu=Button], [data-tsu=IconButton]')).map((c) => {
							const box = c.matches('button, input, select') ? c : c.querySelector('button, input, select') ?? c;
							return Math.round(box.getBoundingClientRect().height);
						})
					})),
					coarse
				);
				for (const { size, heights } of rows) assert.equal(new Set(heights).size, 1, `${size}: ${heights.join(', ')}`);
			},
			{ coarse }
		);
	});
