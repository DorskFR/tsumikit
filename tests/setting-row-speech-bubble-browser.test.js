import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { openPages, skip } from './helpers/browser.js';

test('setting rows are alike whatever their control, and a speech bubble points at its speaker', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-voice-panel.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = openPages();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><meta name="viewport" content="width=device-width"><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		const got = await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
			const box = (/** @type {Element} */ el) => el.getBoundingClientRect().toJSON();
			const rows = [...document.querySelectorAll('#rows > [data-tsu="SettingRow"]')];
			const tail = (/** @type {string} */ id) => {
				const el = /** @type {HTMLElement} */ (document.getElementById(id));
				const own = box(el);
				const tip = box(/** @type {Element} */ (el.querySelector('.speech-tail')));
				return { left: own.left - tip.left, right: tip.right - own.right, bottom: own.bottom - tip.bottom, spill: Math.max(...[...el.children].filter((c) => !c.matches('.speech-tail')).map((c) => box(c).right + c.scrollWidth - c.clientWidth)) - own.right };
			};
			return {
				rows: rows.map(box),
				ends: rows.map((r) => box(/** @type {Element} */ (r.lastElementChild)).right),
				select: box(/** @type {Element} */ (document.querySelector('#rows select'))),
				spill: rows.map((r) => r.scrollWidth - r.clientWidth),
				left: tail('left'),
				right: tail('right')
			};
		});
		for (const r of got.rows) assert.ok(r.height >= 44, `a finger hits every row (${r.height})`);
		assert.deepEqual(got.select, got.rows[0], 'the select covers its whole row');
		assert.ok(Math.abs(got.ends[1] - got.ends[2]) < 1, 'controls end on one line');
		assert.deepEqual(got.spill, [0, 0, 0], 'a long value is cut, not pushed out');
		assert.ok(got.left.left > 7 && got.left.right < 0, 'the tail is on the left');
		assert.ok(got.right.right > 7 && got.right.left < 0, 'the tail is on the right');
		assert.ok(got.right.bottom > 13, 'the tail stays on the side of the bubble');
		assert.ok(got.right.spill < 0, 'a long word breaks');
		await page.getByLabel('Voice', { exact: true }).selectOption('onyx');
		assert.match(await page.locator('#rows').innerText(), /onyx/);
	} finally {
		await instance.close();
	}
});
