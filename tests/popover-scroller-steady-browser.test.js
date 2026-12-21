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

// The panel scrolls an inner list, not itself, so its own scrollHeight equals
// whatever height it was capped to: neither side of the mid-screen trigger fits it.
test('a capped panel whose inner list scrolls settles on one side and stays there', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-popover-scroller.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 420 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await page.focus('[data-tsu="Popover"]');
		await page.keyboard.press('Enter');
		await page.waitForSelector('.scroller:popover-open');
		await page.waitForTimeout(300);

		const seen = await page.evaluate(
			() =>
				new Promise((done) => {
					const panel = /** @type {HTMLElement} */ (document.querySelector('.scroller'));
					/** @type {string[]} */
					const states = [];
					const end = performance.now() + 1000;
					const sample = () => {
						const r = panel.getBoundingClientRect();
						const s = `${panel.dataset.side}@${Math.round(r.top)}/${Math.round(r.height)}`;
						if (states.at(-1) !== s) states.push(s);
						if (performance.now() < end) requestAnimationFrame(sample);
						else done(states);
					};
					requestAnimationFrame(sample);
				})
		);
		assert.equal(/** @type {string[]} */ (seen).length, 1, `placement changed while open: ${JSON.stringify(seen)}`);

		const box = await page.evaluate(() => {
			const panel = /** @type {HTMLElement} */ (document.querySelector('.scroller'));
			const list = /** @type {HTMLElement} */ (panel.querySelector('.list'));
			const p = panel.getBoundingClientRect();
			const t = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="Popover"]')).getBoundingClientRect();
			const apply = /** @type {HTMLElement} */ (panel.querySelector('.act button:last-child')).getBoundingClientRect();
			return {
				top: p.top,
				bottom: p.bottom,
				vh: document.documentElement.clientHeight,
				triggerTop: t.top,
				triggerBottom: t.bottom,
				listScrolls: list.scrollHeight > list.clientHeight,
				applyInside: apply.top >= p.top && apply.bottom <= p.bottom + 0.5 && apply.bottom <= document.documentElement.clientHeight
			};
		});
		const where = JSON.stringify(box);
		assert.ok(box.top >= 0 && box.bottom <= box.vh, `inside the viewport, ${where}`);
		assert.ok(box.bottom <= box.triggerTop || box.top >= box.triggerBottom, `does not cover the trigger, ${where}`);
		assert.ok(box.listScrolls, `the list scrolls inside, ${where}`);
		assert.ok(box.applyInside, `Apply stays visible, ${where}`);
	} finally {
		await instance.close();
	}
});
