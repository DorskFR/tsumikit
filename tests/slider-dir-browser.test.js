import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';

const PLAYWRIGHT = 'playwright';
const SHOTS = process.env.SLIDER_SHOTS;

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
const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-slider-dir.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];

/**
 * @template T
 * @param {string} which
 * @param {(page: any) => Promise<T>} probe
 * @returns {Promise<T>}
 */
async function withFixture(which, probe) {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 420, height: 600 } });
		await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`);
		await page.addScriptTag({ content: bundle });
		await page.evaluate((/** @type {string} */ w) => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props: { which: w } });
			flushSync();
		}, which);
		if (SHOTS) {
			await mkdir(SHOTS, { recursive: true });
			await page.screenshot({ path: `${SHOTS}/${which}.png`, clip: { x: 0, y: 0, width: 420, height: which === 'slider' ? 260 : 300 } });
		}
		return await probe(page);
	} finally {
		await instance.close();
	}
}

/** The painted colour at fractions of an element's width, on its middle row. @param {any} page @param {string} selector @param {number[]} at */
async function colours(page, selector, at) {
	const png = await page.locator(selector).screenshot();
	return page.evaluate(
		async (/** @type {{ src: string, at: number[] }} */ { src, at }) => {
			const img = new Image();
			img.src = src;
			await img.decode();
			const c = document.createElement('canvas');
			c.width = img.width;
			c.height = img.height;
			const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
			g.drawImage(img, 0, 0);
			const y = Math.floor(img.height / 2);
			return at.map((f) => [...g.getImageData(Math.floor(img.width * f), y, 1, 1).data.slice(0, 3)].join(','));
		},
		{ src: `data:image/png;base64,${png.toString('base64')}`, at }
	);
}

test('a Slider in a dir="rtl" context, or with reverse, fills from the right and mirrors its ticks and marks', { skip }, async () => {
	const got = await withFixture('slider', async (page) => {
		/** @type {Record<string, { fill: string[], ticks: number[], marks: number[] }>} */
		const out = {};
		for (const id of ['ltr', 'rtl', 'reverse']) {
			const fill = await colours(page, `#${id} input`, [0.1, 0.9]);
			const geo = await page.evaluate((/** @type {string} */ id) => {
				const x = (/** @type {Element} */ el) => Math.round(el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2);
				return {
					ticks: [...document.querySelectorAll(`#${id} .tick`)].map(x),
					marks: [...document.querySelectorAll(`#${id} .mark`)].map(x)
				};
			}, id);
			out[id] = { fill, ...geo };
		}
		return out;
	});
	const [accent, rail] = got.ltr.fill;
	assert.notEqual(accent, rail, 'the filled part and the rail paint differently');
	for (const id of ['rtl', 'reverse']) {
		assert.deepEqual(got[id].fill, [rail, accent], `${id}: rail on the left, fill on the right`);
		assert.deepEqual(got[id].ticks, [...got.ltr.ticks].reverse(), `${id}: ticks mirrored`);
		assert.ok(got[id].marks[0] > got[id].marks[1], `${id}: the min mark is on the right ${got[id].marks}`);
	}
	assert.ok(got.ltr.marks[0] < got.ltr.marks[1]);
});

test('VolumeSlider: the slider hit area is at least 24px across its track, and muteBox sizes the mute button', { skip }, async () => {
	const got = await withFixture('volume', (page) =>
		page.evaluate(() => {
			const box = (/** @type {string} */ s) => {
				const r = /** @type {HTMLElement} */ (document.querySelector(s)).getBoundingClientRect();
				return [Math.round(r.width), Math.round(r.height)];
			};
			const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
			return {
				slab: box('#vol-default [data-part="slab"]')[1],
				vertical: box('#vol-vertical [data-part="slab"]')[0],
				verticalTrack: box('#vol-vertical [data-part="track"]')[1],
				verticalSlabHeight: box('#vol-vertical [data-part="slab"]')[1],
				mute: box('#vol-default [data-part="mute"]'),
				md: box('#vol-md [data-part="mute"]'),
				boxMd: Math.round(2.5 * rem)
			};
		})
	);
	assert.ok(got.slab >= 24, `horizontal slab ${got.slab}px`);
	assert.ok(got.vertical >= 24, `vertical slab ${got.vertical}px`);
	assert.equal(got.verticalTrack, got.verticalSlabHeight, 'a vertical track runs the full slab height');
	assert.deepEqual(got.md, [got.boxMd, got.boxMd], `muteBox="md" ${got.md}`);
	assert.ok(got.mute[0] < got.md[0], `default sm mute ${got.mute} stays smaller`);
});
