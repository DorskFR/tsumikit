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

const styles = async () =>
	(
		await Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
		)
	).join('\n');

/** @param {{ coarse?: boolean }} opts @param {(page: any) => Promise<void>} run */
async function withPage({ coarse = false }, run) {
	const [bundle, css] = await Promise.all([buildFixture('mount-panel-menu.js'), styles()]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 600, height: 900 }, reducedMotion: 'reduce', ...(coarse ? { hasTouch: true, isMobile: true } : {}) });
		await page.setContent(`<!doctype html><html data-theme="dark"><head><style>${css}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await run(page);
	} finally {
		await instance.close();
	}
}

/** @param {any} page */
const panelState = (page) =>
	page.evaluate(() => {
		const el = document.querySelector('#state');
		return { open: el?.getAttribute('data-open') ?? 'unmounted', closes: Number(el?.getAttribute('data-closes') ?? -1), popovers: document.querySelectorAll(':popover-open').length };
	});

test('Escape closes a Menu inside an overlay ResizablePanel first; the next Escape closes the panel', { skip }, async () => {
	await withPage({}, async (page) => {
		await page.click('#ghost');
		await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'menuitem');
		assert.deepEqual(await panelState(page), { open: 'true', closes: 0, popovers: 1 });

		await page.keyboard.press('Escape');
		assert.deepEqual(await panelState(page), { open: 'true', closes: 0, popovers: 0 });

		await page.keyboard.press('Escape');
		assert.equal(await page.locator('[role="dialog"][aria-label="Drawer"]').count(), 0);
	});
});

test('Escape with focus left on a Popover trigger closes the popover, not the panel', { skip }, async () => {
	await withPage({}, async (page) => {
		await page.click('#pop');
		await page.waitForFunction(() => document.querySelectorAll(':popover-open').length === 1);
		await page.focus('#pop');
		await page.keyboard.press('Escape');
		assert.deepEqual(await panelState(page), { open: 'true', closes: 0, popovers: 0 });
	});
});

test('a defaultPrevented Escape leaves the panel open', { skip }, async () => {
	await withPage({}, async (page) => {
		await page.evaluate(() => document.querySelector('#icon')?.addEventListener('keydown', (e) => e.preventDefault()));
		await page.focus('#icon');
		await page.keyboard.press('Escape');
		assert.deepEqual(await panelState(page), { open: 'true', closes: 0, popovers: 0 });
	});
});

test('on a coarse pointer the ghost and sm Menu icon triggers answer across a 44px band, like IconButton', { skip }, async () => {
	await withPage({ coarse: true }, async (page) => {
		const report = await page.evaluate(() => {
			/** @type {Record<string, { h: number, top: boolean, bottom: boolean }>} */
			const out = {};
			for (const id of ['icon', 'ghost', 'small']) {
				const el = /** @type {HTMLElement} */ (document.getElementById(id));
				const r = el.getBoundingClientRect();
				const cx = r.left + r.width / 2;
				const cy = r.top + r.height / 2;
				const hits = (/** @type {number} */ y) => el.contains(document.elementFromPoint(cx, y));
				out[id] = { h: Math.round(r.height), top: hits(cy - 21.5), bottom: hits(cy + 21.5) };
			}
			return out;
		});
		assert.ok(report.ghost.h < 44 && report.small.h < 44, `fixture triggers must render under the target: ${JSON.stringify(report)}`);
		for (const [id, v] of Object.entries(report)) assert.ok(v.top && v.bottom, `${id} ${JSON.stringify(v)}`);
	});
});
