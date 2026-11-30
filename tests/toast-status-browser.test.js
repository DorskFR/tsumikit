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

const MESSAGE = 'Lost the connection to the sync server..';

const styles = async () =>
	(
		await Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		)
	).join('\n');

for (const width of [360, 1280])
	for (const theme of ['light', 'dark'])
		test(`status toast stays one row at ${width}px (${theme}) with a 40-character message, detail and action`, { skip }, async () => {
			assert.equal(MESSAGE.length, 40);
			const [bundle, css] = await Promise.all([buildFixture('mount-toaster-focus.svelte.js'), styles()]);
			const instance = await browser.launch();
			try {
				const page = await instance.newPage({ viewport: { width, height: 720 } });
				await page.setContent(
					`<!doctype html><html data-theme="${theme === 'light' ? 'light' : ''}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body style="--toaster-offset-top: 56px"></body></html>`
				);
				await page.addScriptTag({ content: bundle });
				const measure = async () =>
					page.evaluate(() => {
						const box = (/** @type {Element | null} */ el) => {
							const r = /** @type {Element} */ (el).getBoundingClientRect();
							return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width };
						};
						const card = /** @type {HTMLElement} */ (document.querySelector('.lane-top .toast'));
						const msg = /** @type {HTMLElement} */ (card.querySelector('.msg'));
						const parts = ['.toast-icon', '.msg', '.detail', 'button'].map((s) => card.querySelector(s)).filter(Boolean);
						const buttons = [...card.querySelectorAll('button')].map(box);
						return {
							card: box(card),
							parts: parts.map(box),
							buttons,
							msgLines: msg.getClientRects().length,
							msgClipped: msg.scrollWidth > msg.clientWidth,
							lineHeight: parseFloat(getComputedStyle(msg).lineHeight)
						};
					});
				await page.evaluate((/** @type {string} */ message) => {
					const { mount, flushSync, Toaster, toasts } = /** @type {any} */ (globalThis).__fixture;
					mount(Toaster, { target: document.body });
					/** @type {any} */ (globalThis).__id = toasts.status(message, {
						tone: 'warn',
						detail: 'next retry in 12s',
						placement: 'top',
						action: { label: 'Retry', run() {} }
					});
					toasts.ok('Saved', 0);
					flushSync();
				}, MESSAGE);
				await page.waitForTimeout(400);
				for (const busy of [false, true]) {
					if (busy)
						await page.evaluate(() => {
							const { flushSync, toasts } = /** @type {any} */ (globalThis).__fixture;
							toasts.update(/** @type {any} */ (globalThis).__id, { busy: true, detail: 'attempt 3' });
							flushSync();
						});
					await page.waitForTimeout(300);
					const m = await measure();
					const label = `${width}px ${theme}${busy ? ' busy' : ''}`;
					assert.equal(m.msgLines, 1, `${label}: message on one line`);
					assert.ok(m.buttons.length === (busy ? 1 : 2), `${label}: action${busy ? '' : ' + close'}`);
					const tallest = Math.max(...m.parts.map((/** @type {{ height: number }} */ p) => p.height));
					assert.ok(m.card.height <= tallest + 2 * 12 + 2, `${label}: card ${m.card.height}px is one row (tallest part ${tallest}px)`);
					for (const p of m.parts) {
						assert.ok(p.top >= m.card.top && p.bottom <= m.card.bottom, `${label}: part inside the card`);
						assert.ok(p.right <= m.card.right + 0.5, `${label}: nothing overflows to the right`);
					}
					assert.ok(m.card.right <= width && m.card.left >= 0, `${label}: card inside the viewport`);
					assert.ok(m.card.top >= 56, `${label}: top lane clears --toaster-offset-top`);
					if (width === 360) assert.ok(m.msgClipped, `${label}: the long message ellipsizes rather than wrapping`);
				}
				const saved = await page.evaluate(() => {
					const el = /** @type {HTMLElement} */ ([...document.querySelectorAll('.toast')].find((t) => !t.closest('.lane-top')));
					return el.getBoundingClientRect().bottom;
				});
				assert.ok(saved > 720 / 2, 'the other toast stays at the bottom');
				const countdown = await page.evaluate(() => {
					const { flushSync, toasts } = /** @type {any} */ (globalThis).__fixture;
					const id = /** @type {any} */ (globalThis).__id;
					toasts.update(id, { busy: false, message: 'Reconnecting to the server…', detail: 'retry in 4s', action: { label: 'Retry now', run() {} } });
					flushSync();
					const card = /** @type {HTMLElement} */ (document.querySelector('.lane-top .toast'));
					const msg = /** @type {HTMLElement} */ (card.querySelector('.msg'));
					const detail = /** @type {HTMLElement} */ (card.querySelector('.detail'));
					return {
						msgClipped: msg.scrollWidth > msg.clientWidth,
						detailClipped: detail.scrollWidth > detail.clientWidth,
						detailWidth: detail.getBoundingClientRect().width,
						rowWidth: /** @type {HTMLElement} */ (card.querySelector('.toast-text')).getBoundingClientRect().width
					};
				});
				assert.ok(!countdown.detailClipped, `${width}px ${theme}: the countdown "retry in 4s" stays whole`);
				if (width === 360) assert.ok(countdown.msgClipped, `${width}px ${theme}: the message gives way first`);
				const long = await page.evaluate(() => {
					const { flushSync, toasts } = /** @type {any} */ (globalThis).__fixture;
					toasts.update(/** @type {any} */ (globalThis).__id, { detail: 'next automatic retry scheduled in 4 seconds from now' });
					flushSync();
					const card = /** @type {HTMLElement} */ (document.querySelector('.lane-top .toast'));
					const detail = /** @type {HTMLElement} */ (card.querySelector('.detail'));
					const row = /** @type {HTMLElement} */ (card.querySelector('.toast-text'));
					return {
						clipped: detail.scrollWidth > detail.clientWidth,
						ratio: detail.getBoundingClientRect().width / row.getBoundingClientRect().width,
						lines: card.querySelector('.msg')?.getClientRects().length
					};
				});
				assert.ok(long.clipped, `${width}px ${theme}: a very long detail ellipsizes`);
				assert.ok(long.ratio <= 0.4 + 0.01, `${width}px ${theme}: the detail is capped at 40% of the text (${long.ratio.toFixed(2)})`);
				assert.equal(long.lines, 1);
			} finally {
				await instance.close();
			}
		});
