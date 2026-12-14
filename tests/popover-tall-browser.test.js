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
			buildFixture('mount-popover-tall.svelte.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) =>
					readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
				)
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/** @param {any} instance @param {Record<string, unknown>} props */
async function open(instance, props) {
	const page = await instance.newPage({ viewport: { width: 390, height: 844 } });
	await page.setContent(
		`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate((/** @type {Record<string, unknown>} */ init) => {
		const { mount, flushSync, Fixture, props } = /** @type {any} */ (globalThis).__fixture;
		const live = props(init);
		/** @type {any} */ (globalThis).__live = live;
		mount(Fixture, { target: document.body, props: live });
		flushSync();
	}, props);
	await page.focus('[data-tsu="Popover"]');
	await page.keyboard.press('Enter');
	await page.waitForSelector('.pop-panel:popover-open');
	await page.waitForFunction(() => document.querySelector('.pop-panel:popover-open')?.getAnimations().length === 0);
	return page;
}

/** @param {any} page */
const panelBox = (page) =>
	page.evaluate(() => {
		const panel = /** @type {HTMLElement} */ (document.querySelector('.pop-panel:popover-open'));
		const r = panel.getBoundingClientRect();
		const t = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="Popover"]')).getBoundingClientRect();
		return {
			top: r.top,
			bottom: r.bottom,
			vh: document.documentElement.clientHeight,
			triggerTop: t.top,
			triggerBottom: t.bottom,
			scrolls: panel.scrollHeight > panel.clientHeight,
			overflowY: getComputedStyle(panel).overflowY,
			capped: panel.hasAttribute('data-capped'),
			pageScroll: scrollY
		};
	});

test('a 40-item panel on a 390x844 phone stays on screen, scrolls inside and keeps focus inside', { skip }, async () => {
	const instance = await browser.launch();
	try {
		for (const top of ['50vh', '8px', '85vh']) {
			const page = await open(instance, { top, items: 40 });
			const box = await panelBox(page);
			const where = `trigger at ${top}: ${JSON.stringify(box)}`;
			assert.ok(box.top >= 0 && box.bottom <= box.vh, `inside the viewport, ${where}`);
			assert.ok(box.scrolls && box.overflowY === 'auto', `scrolls inside, ${where}`);
			assert.ok(box.bottom <= box.triggerTop || box.top >= box.triggerBottom, `does not cover the trigger, ${where}`);

			for (let i = 0; i < 40; i++) {
				await page.keyboard.press('Tab');
				const focus = await page.evaluate(() => {
					const panel = /** @type {HTMLElement} */ (document.querySelector('.pop-panel'));
					const el = /** @type {HTMLElement} */ (document.activeElement);
					const p = panel.getBoundingClientRect();
					const r = el.getBoundingClientRect();
					return {
						inside: panel.contains(el),
						open: panel.matches(':popover-open'),
						visible: r.top >= p.top - 0.5 && r.bottom <= p.bottom + 0.5,
						text: el.textContent
					};
				});
				assert.ok(focus.open && focus.inside, `tab ${i + 1} stays in the open panel, ${where}: ${JSON.stringify(focus)}`);
				assert.equal(focus.text, `Owner ${i + 1}`, where);
				assert.ok(focus.visible, `tab ${i + 1} scrolls the item into the panel, ${where}`);
			}
			const after = await panelBox(page);
			assert.equal(after.top, box.top, `scrolling inside does not move the panel, ${where}`);
			assert.equal(after.pageScroll, 0, `the page does not scroll, ${where}`);
			await page.close();
		}
	} finally {
		await instance.close();
	}
});

test('a panel that fits keeps its natural height and does not scroll', { skip }, async () => {
	const instance = await browser.launch();
	try {
		const page = await open(instance, { top: '8px', items: 4 });
		const box = await panelBox(page);
		assert.ok(!box.scrolls && !box.capped, JSON.stringify(box));
		assert.ok(box.top >= box.triggerBottom, `below the trigger: ${JSON.stringify(box)}`);
	} finally {
		await instance.close();
	}
});
