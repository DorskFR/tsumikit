import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { openPages, skip } from './helpers/browser.js';

test('blocks that follow each other keep the gap of the text', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-prose-gaps.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = openPages();
	try {
		const page = await instance.newPage({ viewport: { width: 800, height: 900 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		const got = await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
			const probe = document.createElement('i');
			probe.style.display = 'block';
			document.body.append(probe);
			const size = (/** @type {string} */ token) => {
				probe.style.height = `var(${token})`;
				return probe.getBoundingClientRect().height;
			};
			const gaps = (/** @type {string} */ id) => {
				const blocks = [...document.querySelectorAll(`#${id} [data-tsu='Prose'] > *`)];
				return blocks.map((el, i) => {
					const above = i ? blocks[i - 1].getBoundingClientRect().bottom : 0;
					const box = /** @type {HTMLElement} */ (el.parentElement).getBoundingClientRect();
					const gap = el.getBoundingClientRect().top - (i ? above : box.top);
					return [el.tagName, Math.round(gap * 10) / 10];
				});
			};
			return {
				normal: gaps('normal'),
				compact: gaps('compact'),
				sp2: size('--sp-2'),
				sp3: size('--sp-3'),
				sp4: size('--sp-4'),
				sp6: size('--sp-6')
			};
		});
		const tags = ['P', 'P', 'UL', 'P', 'OL', 'BLOCKQUOTE', 'PRE', 'P', 'H2', 'P'];
		const expected = (/** @type {number} */ gap, /** @type {number} */ heading) =>
			tags.map((t, i) => [t, i === 0 ? 0 : t === 'H2' ? heading : i === 9 ? got.sp2 : gap]);
		assert.deepEqual(got.normal, expected(got.sp3, got.sp6));
		assert.deepEqual(got.compact, expected(got.sp2, got.sp4));
	} finally {
		await instance.close();
	}
});
