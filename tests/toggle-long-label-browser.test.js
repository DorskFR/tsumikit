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
const LONG = 'Mentions a deploy to the production cluster in the last seven days of the release train';

test('long Toggle, SegmentedControl and Breadcrumb labels stay on one line, end in an ellipsis and keep their name', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-toggle-long-label.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 390, height: 844 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await page.waitForFunction(() => document.querySelector('#toggle .label')?.hasAttribute('title'));
		const got = await page.evaluate(() => {
			/** @param {string} sel */
			const label = (sel) => {
				const el = /** @type {HTMLElement} */ (document.querySelector(sel));
				const host = /** @type {HTMLElement} */ (el.closest('button, a, [role]'));
				const cs = getComputedStyle(el);
				const range = document.createRange();
				range.selectNodeContents(el);
				const rows = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
				const box = el.getBoundingClientRect();
				const hostBox = host.getBoundingClientRect();
				return {
					rows: rows.size,
					cut: el.scrollWidth > el.clientWidth,
					ellipsis: cs.textOverflow,
					title: el.title,
					inside: box.right <= hostBox.right + 0.5 && box.left >= hostBox.left - 0.5,
					hostFits: hostBox.right <= /** @type {HTMLElement} */ (host.parentElement?.closest('div[id]')).getBoundingClientRect().right + 0.5
				};
			};
			return { toggle: label('#toggle .label'), seg: label('#seg .seg-label'), crumb: label('#crumbs .link') };
		});
		for (const [name, l] of Object.entries(got)) {
			assert.equal(l.rows, 1, `${name}: one line ${JSON.stringify(l)}`);
			assert.ok(l.cut && l.ellipsis === 'ellipsis', `${name}: cut with an ellipsis ${JSON.stringify(l)}`);
			assert.equal(l.title, LONG, `${name}: full label as title while cut`);
			assert.ok(l.inside && l.hostFits, `${name}: stays inside its control and box ${JSON.stringify(l)}`);
		}
		assert.equal(await page.getByRole('button', { name: LONG, exact: true }).count(), 1, 'Toggle keeps its full accessible name');
		assert.equal(await page.getByRole('radio', { name: LONG, exact: true }).count(), 1, 'segment keeps its full accessible name');
		assert.equal(await page.getByRole('link', { name: LONG, exact: true }).count(), 1, 'crumb keeps its full accessible name');
	} finally {
		await instance.close();
	}
});
