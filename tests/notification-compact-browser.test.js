import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';

const PLAYWRIGHT = 'playwright';
/** @returns {Promise<any>} */
async function chromium() {
	try {
		const { chromium } = await import(PLAYWRIGHT);
		return existsSync(chromium.executablePath()) ? chromium : null;
	} catch {
		return null;
	}
}
const browser = await chromium();
const skip = browser ? false : 'playwright chromium executable is not downloaded';
const css = async () =>
	(
		await Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		)
	).join('\n');

for (const [name, width, touch] of /** @type {const} */ ([
	['phone', 360, true],
	['desktop', 1280, false]
]))
	test(`compact rows on ${name}: two lines, the time whole, nothing outside the panel`, { skip }, async () => {
		const b = await browser.launch();
		try {
			const page = await b.newPage({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch });
			await page.setContent(`<style>${await css()}</style><body></body>`);
			await page.addScriptTag({ content: await buildFixture('mount-notification.svelte.js') });
			await page.evaluate(() => {
				const { mount, flushSync, Fixture, props } = /** @type {any} */ (globalThis).__fixture;
				const time = Date.now() - 16 * 60_000;
				const long = 'a title and a text far too long for one line on any phone that people carry around';
				const items = [
					{ id: 'a', title: long, text: long, time, href: '#a' },
					{ id: 'b', title: 'Permission · shop', text: 'Bash: git push', time, actions: [{ id: 'allow', label: 'Allow' }, { id: 'deny', label: 'Deny' }] }
				];
				mount(Fixture, { target: document.body, props: { live: props({ items, compact: true, open: true, dismissable: true, sheet: 'auto', log: [] }) } });
				flushSync();
			});
			await page.waitForTimeout(600);
			const rows = await page.$$eval('[data-tsu="NotificationItem"]', (/** @type {HTMLElement[]} */ els) =>
				els.map((el) => {
					const time = /** @type {HTMLElement} */ (el.querySelector('.notif-time'));
					const text = /** @type {HTMLElement} */ (el.querySelector('.notif-text'));
					return {
						height: el.getBoundingClientRect().height,
						right: el.getBoundingClientRect().right,
						timeCut: time.scrollWidth > time.clientWidth + 1,
						textLines: text.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(text).lineHeight),
						textCut: text.scrollWidth > text.clientWidth + 1
					};
				})
			);
			for (const r of rows) {
				assert.ok(r.height <= 64, `row of ${r.height}px`);
				assert.ok(r.right <= width, 'inside the screen');
				assert.equal(r.timeCut, false);
				assert.ok(r.textLines < 1.5);
			}
			const [allow, deny] = await page.$$eval('.notif-links button', (/** @type {HTMLElement[]} */ els) =>
				els.map((el) => el.getBoundingClientRect())
			);
			assert.ok(deny.left - allow.right >= (touch ? 20 : 8), 'room between yes and no');
			assert.equal(rows[1].textCut, false, 'a short command stays whole beside its actions');
		} finally {
			await b.close();
		}
	});
