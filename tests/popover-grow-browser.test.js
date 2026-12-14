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

test('a panel whose content grows after opening is placed again and stays on a 360px screen', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-popover-grow.svelte.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 360, height: 640 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture, props } = /** @type {any} */ (globalThis).__fixture;
			const live = props({ rows: 0 });
			/** @type {any} */ (globalThis).__live = live;
			mount(Fixture, { target: document.body, props: live });
			flushSync();
		});
		await page.click('[data-tsu="Popover"]');
		const box = () =>
			page.evaluate(() => {
				const panel = /** @type {HTMLElement} */ (document.querySelector('.pop-panel:popover-open'));
				const r = panel.getBoundingClientRect();
				const { clientWidth: vw, clientHeight: vh } = document.documentElement;
				return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: panel.offsetWidth, vw, vh };
			});
		await page.waitForFunction(() => document.querySelector('.pop-panel:popover-open')?.getAnimations().length === 0);
		const before = await box();
		assert.ok(before.bottom <= before.vh, `the loading panel fits: ${JSON.stringify(before)}`);

		await page.evaluate(() => {
			/** @type {any} */ (globalThis).__live.rows = 12;
			/** @type {any} */ (globalThis).__fixture.flushSync();
		});
		await page.waitForFunction(
			() =>
				new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))
		);
		const after = await box();
		assert.ok(after.width > before.width, `the panel widens to its content: ${before.width} → ${after.width}`);
		assert.ok(after.left >= 0 && after.right <= after.vw, `inside the viewport horizontally: ${JSON.stringify(after)}`);
		assert.ok(after.top >= 0 && after.bottom <= after.vh, `inside the viewport vertically: ${JSON.stringify(after)}`);
	} finally {
		await instance.close();
	}
});
