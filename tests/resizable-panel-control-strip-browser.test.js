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

test('panel content scrolls clear of the collapse control and its touch slab', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-resizable-panel-tall.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		for (const hasTouch of [false, true])
			for (const handlePlacement of ['bottom', 'top']) {
				const context = await instance.newContext({ viewport: { width: 1024, height: 700 }, hasTouch, isMobile: hasTouch });
				const page = await context.newPage();
				await page.setContent(
					`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`
				);
				await page.addScriptTag({ content: bundle });
				const r = await page.evaluate((/** @type {string} */ placement) => {
					const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
					mount(Fixture, { target: document.body, props: { handlePlacement: placement } });
					flushSync();
					const content = /** @type {HTMLElement} */ (document.querySelector('.panel-content')).getBoundingClientRect();
					const control = /** @type {HTMLElement} */ (document.querySelector('.collapse-control'));
					const slab = getComputedStyle(control, '::before');
					const box = control.getBoundingClientRect();
					const grow = slab.content === 'none' ? 0 : Math.max(0, -parseFloat(slab.top));
					return { content: [content.top, content.bottom], control: [box.top - grow, box.bottom + grow] };
				}, handlePlacement);
				const [cTop, cBottom] = r.content;
				const [hTop, hBottom] = r.control;
				const label = `${handlePlacement}, touch ${hasTouch}`;
				if (handlePlacement === 'bottom') assert.ok(cBottom <= hTop + 0.5, `${label}: content ends ${cBottom}, control hit area starts ${hTop}`);
				else assert.ok(cTop >= hBottom - 0.5, `${label}: content starts ${cTop}, control hit area ends ${hBottom}`);
				await context.close();
			}
	} finally {
		await instance.close();
	}
});
