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

const CONSUMER_RESET = `
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
button { padding: 0; border: 0; border-radius: 0; background: none; min-width: 0; min-height: 0; font: inherit; }
.app button { padding: 0; border: 0; min-height: 0; }
.app .row button { padding: 0; border: 0; min-width: 0; min-height: 0; }
.app .row .mine { padding: 10px; }
.app .gone { display: none; }
`;

test('the default Popover trigger keeps its chrome under one- and two-class consumer button resets', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-popover-reset.js'),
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
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style><style>${CONSUMER_RESET}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		const got = await page.evaluate(() => {
			const px = (/** @type {string} */ v) => Number.parseFloat(v);
			const probe = document.createElement('div');
			document.body.append(probe);
			const token = (/** @type {string} */ name) => {
				probe.style.paddingLeft = `var(${name})`;
				return px(getComputedStyle(probe).paddingLeft);
			};
			const trigger = (/** @type {string} */ id) => {
				const el = /** @type {HTMLElement} */ (document.querySelector(`#${id} [data-tsu="Popover"]`));
				const cs = getComputedStyle(el);
				return {
					pad: px(cs.paddingLeft),
					border: px(cs.borderTopWidth),
					minHeight: px(cs.minHeight),
					height: el.getBoundingClientRect().height
				};
			};
			return {
				sp1: token('--sp-1'),
				edge: token('--edge-width'),
				box: token('--box-sm'),
				plain: trigger('plain'),
				row: trigger('row'),
				owned: trigger('owned'),
				classedShown: /** @type {HTMLElement} */ (document.querySelector('#classed [data-tsu="Popover"]')).getClientRects().length > 0
			};
		});
		for (const where of /** @type {const} */ (['plain', 'row'])) {
			const t = got[where];
			assert.equal(t.pad, got.sp1, `${where}: padding ${JSON.stringify(got)}`);
			assert.equal(t.border, got.edge, `${where}: border ${JSON.stringify(got)}`);
			assert.equal(t.minHeight, got.box, `${where}: min-height ${JSON.stringify(got)}`);
			assert.ok(t.height >= got.box, `${where}: height ${JSON.stringify(got)}`);
		}
		assert.equal(got.owned.pad, 10, `a triggerClass rule still wins over the default chrome ${JSON.stringify(got)}`);
		assert.equal(got.classedShown, false, 'a consumer class rule on `class` still hides the trigger');
	} finally {
		await instance.close();
	}
});
