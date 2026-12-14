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

/** @param {string} entry @param {{ width: number, height: number }} viewport */
async function open(entry, viewport) {
	const [bundle, styles] = await Promise.all([
		buildFixture(entry),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	const page = await instance.newPage({ viewport });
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

test('a wide Prose table scrolls inside its block with whole words, and a long code token wraps inside the column', { skip }, async () => {
	const { instance, page } = await open('mount-prose-table.js', { width: 390, height: 844 });
	try {
		const got = await page.evaluate(() => {
			const prose = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="Prose"]'));
			const table = /** @type {HTMLElement} */ (prose.querySelector('table'));
			const code = /** @type {HTMLElement} */ (prose.querySelector('code'));
			const broken = Array.from(table.querySelectorAll('th, td')).filter((cell) => {
				const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const text = node.textContent ?? '';
					let top = null;
					for (let i = 0; i < text.length; i++) {
						if (/\s/.test(text[i])) continue;
						const range = document.createRange();
						range.setStart(node, i);
						range.setEnd(node, i + 1);
						const t = Math.round(range.getBoundingClientRect().top);
						if (top !== null && t !== top && !/[\s-]/.test(text[i - 1] ?? ' ')) return true;
						top = t;
					}
				}
				return false;
			});
			const p = prose.getBoundingClientRect();
			return {
				proseRight: p.right,
				tableRight: table.getBoundingClientRect().right,
				scrolls: table.scrollWidth > table.clientWidth,
				overflowX: getComputedStyle(table).overflowX,
				broken: broken.map((c) => c.textContent),
				codeRight: code.getBoundingClientRect().right,
				docWidth: document.documentElement.scrollWidth,
				vw: innerWidth
			};
		});
		assert.ok(got.scrolls && got.overflowX === 'auto', `the table scrolls: ${JSON.stringify(got)}`);
		assert.ok(got.tableRight <= got.proseRight + 0.5, `the table stays in the prose column: ${JSON.stringify(got)}`);
		assert.deepEqual(got.broken, [], 'no cell breaks inside a word');
		assert.ok(got.codeRight <= got.proseRight + 0.5, `the code token wraps inside: ${JSON.stringify(got)}`);
		assert.ok(got.docWidth <= got.vw, `the page does not scroll sideways: ${JSON.stringify(got)}`);
	} finally {
		await instance.close();
	}
});
