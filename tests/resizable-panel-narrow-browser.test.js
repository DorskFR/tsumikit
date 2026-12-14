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

/**
 * @param {any} page
 * @param {{ side: 'left' | 'right', collapsed: boolean }} props
 * @returns {Promise<{ root: number, main: number, mainLeft: number, rootLeft: number, panel: number }>}
 */
function measure(page, props) {
	return page.evaluate((/** @type {any} */ p) => {
		const { mount, unmount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		const app = mount(Fixture, { target: document.body, props: p });
		flushSync();
		const root = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="ResizablePanel"]')).getBoundingClientRect();
		const main = /** @type {HTMLElement} */ (document.querySelector('.main')).getBoundingClientRect();
		const panel = /** @type {HTMLElement} */ (document.querySelector('.panel')).getBoundingClientRect();
		const out = { root: root.width, rootLeft: root.left, main: main.width, mainLeft: main.left, panel: panel.width };
		unmount(app);
		flushSync();
		return out;
	}, props);
}

test('in a narrow host the inline main keeps the full width, collapsed or expanded, on either side', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-resizable-panel-narrow.js'),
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
		for (const side of /** @type {const} */ (['left', 'right']))
			for (const collapsed of [true, false]) {
				const m = await measure(page, { side, collapsed });
				const at = `${side}, collapsed=${collapsed}: ${JSON.stringify(m)}`;
				assert.ok(m.root > 300, at);
				assert.ok(Math.abs(m.main - m.root) < 1, `main spans the host, ${at}`);
				assert.ok(Math.abs(m.mainLeft - m.rootLeft) < 1, `main starts at the host edge, ${at}`);
				if (!collapsed) assert.ok(m.panel > 0, `the expanded panel overlays, ${at}`);
			}

		await page.setViewportSize({ width: 1200, height: 800 });
		const wide = await measure(page, { side: 'left', collapsed: false });
		assert.ok(Math.abs(wide.main + wide.panel - wide.root) < 1, `a wide host keeps the two tracks: ${JSON.stringify(wide)}`);
	} finally {
		await instance.close();
	}
});
