import assert from 'node:assert/strict';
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

test('focus stays in the Composer textarea across busy toggles; busy is readonly + aria-busy', { skip }, async () => {
	const bundle = await buildFixture('ComposerGuardMount.svelte.js');
	const instance = await browser.launch();
	try {
		const page = await instance.newPage();
		await page.setContent('<!doctype html><html><head></head><body></body></html>');
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const w = /** @type {any} */ (globalThis);
			const { mount, flushSync, Fixture, props } = w.__fixture;
			w.__sent = [];
			w.__props = props({
				onsubmit: (/** @type {string} */ v) => {
					w.__sent.push(v);
					w.__props.busy = true;
				}
			});
			mount(Fixture, { target: document.body, props: w.__props });
			flushSync();
		});
		const set = (/** @type {Record<string, unknown>} */ patch) =>
			page.evaluate((/** @type {Record<string, unknown>} */ p) => {
				const w = /** @type {any} */ (globalThis);
				Object.assign(w.__props, p);
				w.__fixture.flushSync();
			}, patch);
		const state = () =>
			page.evaluate(() => {
				const el = /** @type {HTMLTextAreaElement} */ (document.querySelector('[data-tsu="Composer"] textarea'));
				const send = /** @type {HTMLButtonElement} */ (document.querySelector('[data-tsu="Composer"] [aria-label="Send"]'));
				return {
					focused: document.activeElement === el,
					disabled: el.disabled,
					readOnly: el.readOnly,
					ariaBusy: el.getAttribute('aria-busy'),
					value: el.value,
					sendDisabled: send.disabled,
					sent: [.../** @type {any} */ (globalThis).__sent]
				};
			});

		const field = page.locator('[data-tsu="Composer"] textarea');
		await field.click();
		await page.keyboard.type('hello');
		await page.keyboard.press('Enter');
		await page.waitForTimeout(50);
		let s = await state();
		assert.deepEqual(s.sent, ['hello']);
		assert.deepEqual(
			{ focused: s.focused, disabled: s.disabled, readOnly: s.readOnly, ariaBusy: s.ariaBusy, sendDisabled: s.sendDisabled },
			{ focused: true, disabled: false, readOnly: true, ariaBusy: 'true', sendDisabled: false }
		);

		await page.keyboard.type('x');
		await page.keyboard.press('Enter');
		s = await state();
		assert.equal(s.value, 'hello', 'readonly while busy');
		assert.deepEqual(s.sent, ['hello'], 'no resubmit while busy');

		await set({ busy: false, value: '' });
		await page.waitForTimeout(50);
		s = await state();
		assert.equal(s.focused, true, 'focus survives busy -> false');
		assert.equal(s.readOnly, false);
		assert.equal(s.ariaBusy, null);
		await page.keyboard.type('again');
		assert.equal((await state()).value, 'again');

		await set({ busy: true });
		await set({ busy: false });
		assert.equal((await state()).focused, true, 'a second toggle keeps focus too');

		await page.focus('[data-tsu="Composer"] [aria-label="Send"]');
		await set({ busy: true });
		await page.waitForTimeout(50);
		assert.equal(
			await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
			'Send',
			'a focused send button keeps focus while busy'
		);

		await set({ busy: false, disabled: true });
		s = await state();
		assert.equal(s.disabled, true, 'the disabled prop keeps native disabled');
	} finally {
		await instance.close();
	}
});
