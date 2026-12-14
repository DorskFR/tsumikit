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
const LONG = 'Quarterly infrastructure reliability review for every production region and its on-call rotation';

test('long labels on Menu items, Tabs, FilterChips and Popover triggers stay on one line, end in an ellipsis and keep their name', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-menu-long-label.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 320, height: 800 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await page.waitForSelector('.pop-panel:popover-open .menu-item');
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		const got = await page.evaluate((/** @type {string} */ long) => {
			/** @param {Element | null} label @param {Element | null} control */
			const probe = (label, control) => {
				if (!(label instanceof HTMLElement) || !(control instanceof HTMLElement)) return null;
				const cs = getComputedStyle(label);
				const range = document.createRange();
				range.selectNodeContents(label);
				const lineHeight = range.getClientRects()[0]?.height ?? 0;
				const box = control.getBoundingClientRect();
				return {
					ellipsis: cs.textOverflow === 'ellipsis',
					cut: label.scrollWidth - label.clientWidth > 1,
					oneLine: label.getBoundingClientRect().height <= lineHeight * 1.5,
					inViewport: box.left >= 0 && box.right <= document.documentElement.clientWidth,
					name: control.getAttribute('aria-label') ?? control.textContent?.replace(/\s+/g, ' ').trim(),
					title: label.title
				};
			};
			const tab = [...document.querySelectorAll('#tabs [role=tab]')].find((t) => t.textContent?.includes('Quarterly')) ?? null;
			const chip = [...document.querySelectorAll('#chips [data-chip], #chips [data-tsu=Toggle]')].find((t) => t.textContent?.includes('Quarterly')) ?? null;
			const trigger = document.querySelector('#trigger [data-tsu=Popover]');
			const item = [...document.querySelectorAll('.menu-item')].find((t) => t.textContent?.includes('Quarterly')) ?? null;
			return {
				long,
				tab: probe(tab?.querySelector('.label') ?? null, tab),
				chip: probe(chip?.querySelector('.text') ?? null, chip),
				trigger: probe(trigger?.querySelector('.pop-label') ?? null, trigger),
				item: probe(item?.querySelector('.menu-label') ?? null, item)
			};
		}, LONG);
		for (const key of /** @type {const} */ (['tab', 'chip', 'trigger', 'item'])) {
			const g = got[key];
			assert.ok(g, `${key} rendered`);
			assert.ok(g.ellipsis && g.cut, `${key} is cut with an ellipsis: ${JSON.stringify(g)}`);
			assert.ok(g.oneLine, `${key} stays on one line: ${JSON.stringify(g)}`);
			assert.ok(g.inViewport || key === 'tab' || key === 'chip', `${key} stays inside the viewport: ${JSON.stringify(g)}`);
			assert.ok(g.name?.includes(LONG), `${key} keeps the full accessible name: ${JSON.stringify(g)}`);
			assert.equal(g.title, LONG, `${key} shows the full label as its title`);
		}
	} finally {
		await instance.close();
	}
});
