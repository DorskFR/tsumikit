import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { browser, openPages, skip } from './helpers/browser.js';

const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-input-group-nested.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/** @param {{ size: string, bar: boolean, touch: boolean }} view */
async function measure({ size, bar, touch }) {
	const pages = openPages();
	try {
		const page = await pages.newPage({ viewport: { width: 390, height: 600 }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
		await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		return await page.evaluate(async (/** @type {{ size: string, value: string }} */ props) => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props });
			flushSync();
			for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
			const group = /** @type {HTMLElement} */ (document.querySelector('.ig'));
			const outer = group.getBoundingClientRect();
			const band = Number.parseFloat(getComputedStyle(group, '::before').height);
			return {
				bar: group.classList.contains('ig-bar'),
				inner: { left: outer.left + 1, right: outer.right - 1, bottom: outer.bottom - 1, top: group.classList.contains('ig-bar') ? outer.bottom - band : outer.top + 1 },
				buttons: [...group.querySelectorAll('.file-btn, .btn, .pop-trigger')].map((el) => {
					const { left, right, top, bottom } = el.getBoundingClientRect();
					const css = getComputedStyle(el);
					return {
						name: el.getAttribute('aria-label') ?? '',
						box: { left, right, top, bottom },
						corners: [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomRightRadius, css.borderBottomLeftRadius].map((r) => r !== '0px')
					};
				})
			};
		}, { size, value: bar ? 'one\ntwo\nthree' : '' });
	} finally {
		await pages.close();
	}
}

for (const size of ['sm', 'md', 'lg'])
	for (const bar of [false, true])
		test(`size ${size}, ${bar ? 'controls in the bar' : 'one row'}: buttons nested in an adornment fill the field inside its border, only the outer ones rounded`, { skip }, async () => {
			for (const touch of [false, true]) {
				const { inner, buttons, ...got } = await measure({ size, bar, touch });
				assert.equal(got.bar, bar);
				assert.equal(buttons.length, 5);
				for (const [i, { name, box, corners }] of buttons.entries()) {
					const at = `${name}, ${touch ? 'touch' : 'mouse'}: ${JSON.stringify({ box, inner })}`;
					assert.ok(Math.abs(box.top - inner.top) < 0.1, `top of ${at}`);
					assert.ok(Math.abs(box.bottom - inner.bottom) < 0.1, `bottom of ${at}`);
					assert.ok(box.left > inner.left - 0.1 && box.right < inner.right + 0.1, `sides of ${at}`);
					const [first, last] = [i === 0, i === buttons.length - 1];
					assert.deepEqual(corners, [first && !bar, last && !bar, last, first], `corners of ${at}`);
				}
			}
		});
