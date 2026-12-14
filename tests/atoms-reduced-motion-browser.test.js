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
const styles = (
	await Promise.all(['tokens', 'themes', 'reset'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')))
).join('\n');

/** Movement left on each atom part once the user asks for reduced motion. */
const PARTS = {
	'checkbox tick': ['.checkbox .tick', ''],
	'gauge fill': ['[data-tsu=Gauge] .fill', ''],
	'link underline': ['.link .link-ink', ''],
	'segmented progress bar': ['[data-tsu=SegmentedProgress] .bar', ''],
	'switch knob': ['.switch .knob', ''],
	'swatch': ['[data-tsu=Swatch]', ''],
	'button morph layer': ['.btn-layer', ''],
	'input focus bloom': ['input.input', '']
};

/** @param {'reduce' | 'no-preference'} reducedMotion */
async function motion(reducedMotion) {
	const bundle = await buildFixture('mount-reduced-motion.js');
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ reducedMotion });
		await page.setContent(`<!doctype html><html data-theme="dark" data-fx-focus="bloom"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
		});
		await page.focus('input.input');
		return await page.evaluate((/** @type {Record<string, [string, string]>} */ parts) => {
			const moving = /^(all|scale|translate|transform|rotate|background-size|stroke-dashoffset)$/;
			/** @type {Record<string, string>} */
			const out = {};
			for (const [name, [sel, pseudo]] of Object.entries(parts)) {
				const el = document.querySelector(sel);
				if (!el) {
					out[name] = 'missing';
					continue;
				}
				const cs = getComputedStyle(el, pseudo || null);
				const props = cs.transitionProperty.split(',').map((p) => p.trim());
				const durs = cs.transitionDuration.split(',').map((d) => Number.parseFloat(d));
				const movingTransition = props.some((p, i) => moving.test(p) && (durs[i % durs.length] ?? 0) >= 0.001);
				const animated = cs.animationName !== 'none' && Number.parseFloat(cs.animationDuration) >= 0.001;
				out[name] = movingTransition || animated ? 'moves' : 'still';
			}
			return out;
		}, PARTS);
	} finally {
		await instance.close();
	}
}

test('every atom part that moves by default holds still under prefers-reduced-motion', { skip }, async () => {
	const [normal, reduced] = await Promise.all([motion('no-preference'), motion('reduce')]);
	for (const name of Object.keys(PARTS)) {
		assert.equal(normal[name], 'moves', `${name} moves without a preference`);
		assert.equal(reduced[name], 'still', `${name} holds still when reduced`);
	}
});
