import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { openPages, skip } from './helpers/browser.js';

const bundle = await buildFixture('mount-modal-drawer-toaster.svelte.js');

test('a toast outlives the dialog it was moved into when that is taken off the page', { skip }, async () => {
	const pages = openPages();
	try {
		const page = await pages.newPage();
		await page.setContent('<!doctype html><html><body></body></html>');
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const g = /** @type {any} */ (globalThis);
			const { mount, flushSync, Fixture, props } = g.__fixture;
			g.live = props({ sheet: false });
			mount(Fixture, { target: document.body, props: g.live });
			flushSync();
		});
		// The sheet goes in the same tick as the toast, and after the toast has moved into it.
		for (const settled of [false, true])
			for (let i = 0; i < 10; i++) {
				const text = `Sent ${settled} ${i}`;
				const inside = await page.evaluate(
					async (/** @type {[string, boolean]} */ [message, wait]) => {
						const { live, __fixture } = /** @type {any} */ (globalThis);
						const { toasts, flushSync } = __fixture;
						live.sheet = true;
						flushSync();
						await new Promise((r) => requestAnimationFrame(r));
						toasts.ok(message, 0);
						if (wait) {
							flushSync();
							await new Promise((r) => requestAnimationFrame(r));
						}
						const moved = !!document.querySelector('dialog:modal .toast');
						live.sheet = false;
						return moved;
					},
					[text, settled]
				);
				if (settled) assert.ok(inside, 'the toast was in the dialog');
				await page.waitForTimeout(i ? 30 : 500);
				assert.equal(await page.locator('dialog:modal').count(), 0);
				assert.ok(await page.getByText(text, { exact: true }).isVisible(), `${text} is on screen`);
				await page.evaluate(() => {
					const { toasts, flushSync } = /** @type {any} */ (globalThis).__fixture;
					for (const t of [...toasts.items]) toasts.dismiss(t.id);
					flushSync();
				});
				await page.waitForFunction(() => !(/** @type {any} */ (globalThis).__fixture.toasts.items.length));
			}
	} finally {
		await pages.close();
	}
});
