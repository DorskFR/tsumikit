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

/** @param {string} entry @param {{ width: number, height: number }} viewport @param {Record<string, unknown>} [extra] */
async function open(entry, viewport, extra = {}) {
	const [bundle, styles] = await Promise.all([
		buildFixture(entry),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	const page = await instance.newPage({ viewport, ...extra });
	await page.setContent(
		`<!doctype html><html lang="en" data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	return { instance, page };
}


test('on a touch screen the NotificationItem title link is a touch-target tall hit box that overlaps nothing', { skip }, async () => {
	const measure = async (/** @type {Record<string, unknown>} */ extra) => {
		const { instance, page } = await open('mount-notification-item-touch.js', { width: 390, height: 844 }, extra);
		try {
			return await page.evaluate(() => {
				const link = /** @type {HTMLElement} */ (document.querySelector('a.notif-title'));
				const text = /** @type {HTMLElement} */ (document.querySelector('.notif-text'));
				const probe = document.createElement('div');
				probe.style.height = 'var(--touch-target)';
				document.body.append(probe);
				return {
					height: link.getBoundingClientRect().height,
					gap: text.getBoundingClientRect().top - link.getBoundingClientRect().bottom,
					cut: link.scrollWidth > link.clientWidth,
					target: probe.getBoundingClientRect().height,
					dismissHit: (() => {
						const b = /** @type {HTMLElement} */ (document.querySelector('.notif-dismiss button'));
						return getComputedStyle(b, '::after').content !== 'none' || getComputedStyle(b, '::before').content !== 'none';
					})()
				};
			});
		} finally {
			await instance.close();
		}
	};
	const fine = await measure({});
	const touch = await measure({ hasTouch: true, isMobile: true });
	assert.ok(touch.height >= touch.target - 0.5, `link height ${JSON.stringify(touch)}`);
	assert.ok(touch.gap >= 0, `the body text stays below the link: ${JSON.stringify(touch)}`);
	assert.ok(fine.height < touch.height, 'fine pointers keep the compact line');
	assert.ok(touch.cut, 'the long title still ellipsises');
	assert.ok(touch.dismissHit, 'the dismiss button keeps its hit slab');
});
