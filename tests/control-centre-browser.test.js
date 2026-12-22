import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { after } from 'node:test';
import { buildFixture } from './fixtures/build.mjs';

const PLAYWRIGHT = 'playwright';
/** @type {any} */
let browser;
try {
	browser = await (await import(PLAYWRIGHT)).chromium.launch();
} catch {}
const skip = browser ? false : 'playwright chromium cannot launch';
const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-control-centre.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];
after(() => browser?.close());

const CONTROLS = 'textarea, .mirror, .input, .select, .btn, .disclosure__button';

/** @param {boolean} touch @param {number} scale Enlarges the text alone, as Android's text size setting does. */
async function open(touch, scale) {
	const context = await browser.newContext({ viewport: { width: 420, height: 2800 }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
	const page = await context.newPage();
	await page.setContent(
		`<!doctype html><html data-theme="light" data-mode="light" data-fx-focus="none"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}\n.resize-handle { display: none }</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(
		(/** @type {{ scale: number, controls: string }} */ { scale, controls }) => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
			const els = /** @type {HTMLElement[]} */ ([...document.querySelectorAll(controls)]);
			const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize) * scale);
			els.forEach((el, i) => el.style.setProperty('font-size', `${sizes[i]}px`));
			for (const el of document.querySelectorAll('textarea')) el.dispatchEvent(new Event('input', { bubbles: true }));
		},
		{ scale, controls: CONTROLS }
	);
	await page.waitForTimeout(100);
	return { context, page };
}

/**
 * How far below the centre of its box the text line of each control sits, read from the painted "H": the font says
 * where in a line that glyph belongs.
 * @param {any} page
 * @returns {Promise<Record<string, { off: number, height: number }>>}
 */
async function inkOffsets(page) {
	const shot = (await page.screenshot()).toString('base64');
	return page.evaluate(
		async (/** @type {{ shot: string, controls: string }} */ { shot, controls }) => {
			const image = new Image();
			image.src = `data:image/png;base64,${shot}`;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = image.width;
			canvas.height = image.height;
			const draw = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
			draw.drawImage(image, 0, 0);
			const dpr = devicePixelRatio;
			const ink = (/** @type {Element} */ el) => {
				const r = el.getBoundingClientRect();
				const cs = getComputedStyle(el);
				const x = Math.round((r.left + scrollX + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)) * dpr);
				const y = Math.round((r.top + scrollY + 5) * dpr);
				const w = Math.round(parseFloat(cs.fontSize) * 0.8 * dpr);
				const h = Math.round((r.height - 10) * dpr);
				const { data } = draw.getImageData(x, y, w, h);
				const lum = (/** @type {number} */ i) => data[i] + data[i + 1] + data[i + 2];
				let top = -1;
				let bottom = -1;
				for (let row = 0; row < h; row++) {
					let low = Infinity;
					let high = -Infinity;
					for (let col = 0; col < w; col++) {
						const v = lum((row * w + col) * 4);
						low = Math.min(low, v);
						high = Math.max(high, v);
					}
					if (high - low < 250) continue;
					if (top < 0) top = row;
					bottom = row + 1;
				}
				return top < 0 ? Number.NaN : (y + (top + bottom) / 2) / dpr - (r.top + scrollY) - r.height / 2;
			};
			/** @type {Record<string, { off: number, height: number }>} */
			const out = {};
			const inLine = (/** @type {Element} */ el) => {
				const cs = getComputedStyle(el);
				draw.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
				const m = draw.measureText('H');
				return (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent - m.actualBoundingBoxAscent) / 2;
			};
			for (const el of document.querySelectorAll(controls))
				if (el.id) out[el.id] = { off: ink(el) - inLine(el), height: el.getBoundingClientRect().height };
			return out;
		},
		{ shot, controls: CONTROLS }
	);
}

for (const touch of [false, true])
	for (const scale of [1, 1.3, 1.5])
		test(`a single line is centred in every control (${touch ? 'coarse' : 'fine'}, text x${scale})`, { skip }, async () => {
			const { context, page } = await open(touch, scale);
			try {
				const offsets = await inkOffsets(page);
				if (process.env.CENTRE_LOG) console.log(JSON.stringify({ touch, scale, offsets }));
				// A full-page screenshot resets the touch emulation, so the whole page has to fit the viewport.
				assert.ok(offsets['input-md'].height >= (touch ? 44 : 40), `measured with the ${touch ? 'coarse' : 'fine'} sizes`);
				assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
				assert.equal(Object.keys(offsets).filter((id) => id !== 'rows-3').length, 37);
				// The browser lays out a select's text itself and rounds enlarged text to a lower pixel.
				const off = Object.entries(offsets).filter(([id, o]) => id !== 'rows-3' && !(Math.abs(o.off) <= (scale > 1 && id.startsWith('select') ? 2 : 1)));
				assert.deepEqual(off, []);
				const mirrors = await page.evaluate(() =>
					[...document.querySelectorAll('.mirror')].map((m) => {
						const field = /** @type {Element} */ (m.nextElementSibling);
						const box = (/** @type {Element} */ el) => {
							const cs = getComputedStyle(el);
							return [cs.paddingTop, cs.paddingBottom, cs.lineHeight, el.getBoundingClientRect().height];
						};
						return [box(m), box(field)];
					})
				);
				assert.equal(mirrors.length, 6);
				for (const [mirror, field] of mirrors) assert.deepEqual(mirror, field, 'the mirror shares the box of its field');
			} finally {
				await context.close();
			}
		});

for (const touch of [false, true])
	test(`a one-row field grows by whole lines and its text stays put (${touch ? 'coarse' : 'fine'})`, { skip }, async () => {
		const { context, page } = await open(touch, 1);
		try {
			const state = (/** @type {string} */ id, /** @type {string} */ value) =>
				page.evaluate(
					async (/** @type {{ id: string, value: string }} */ { id, value }) => {
						const el = /** @type {HTMLTextAreaElement} */ (document.getElementById(id));
						el.value = value;
						el.dispatchEvent(new Event('input', { bubbles: true }));
						await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
						const cs = getComputedStyle(el);
						return { height: el.getBoundingClientRect().height, top: parseFloat(cs.paddingTop), line: parseFloat(cs.lineHeight), scrolls: el.scrollHeight - el.clientHeight };
					},
					{ id, value }
				);
			for (const size of ['sm', 'md', 'lg'])
				for (const variant of ['autoresize', 'top', 'mirror']) {
					const id = `textarea-${size}-${variant}`;
					const one = await state(id, 'H');
					const floor = { sm: 32, md: touch ? 44 : 40, lg: 48 }[size];
					assert.equal(one.height, floor, `${id}: one line keeps the control height`);
					for (const lines of [2, 3]) {
						const s = await state(id, 'H\n'.repeat(lines - 1) + 'H');
						assert.ok(Math.abs(s.height - one.height - (lines - 1) * one.line) <= 1, `${id}: ${lines} lines are ${s.height}px`);
						assert.equal(s.top, one.top, `${id}: the first line stays put`);
						assert.ok(s.scrolls <= 1, `${id}: nothing to scroll`);
					}
				}
			const three = await state('rows-3', 'H');
			assert.equal(three.top, 8, 'more rows keep the tighter padding');
			assert.ok(Math.abs(three.height - (3 * three.line + 18)) <= 1, `three rows: ${three.height}`);
		} finally {
			await context.close();
		}
	});
