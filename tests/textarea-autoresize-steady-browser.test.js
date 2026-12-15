import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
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

const SLOW = 'set TSUMIKIT_SLOW=1 to run: 3 minutes of typing, for changes to Textarea autoresize';
const browser = process.env.TSUMIKIT_SLOW ? await chromium() : null;
const skip = process.env.TSUMIKIT_SLOW ? (browser ? false : 'playwright chromium cannot launch') : SLOW;

const TEXT = 'And give me the list of what we need to do to close the gaps and have a logical system (and a grid / diagram of what a logical system would look like) so we can plan it';

/** @type {{ grouped: boolean, rows: number, resize: string, maxHeight?: string }[]} */
const configs = [];
for (const grouped of [true, false])
	for (const rows of [1, 2])
		for (const resize of ['top', 'bottom'])
			for (const maxHeight of [undefined, '5rem']) configs.push({ grouped, rows, resize, maxHeight });

/** @type {string} */
let page0 = '';
/** @type {string} */
let bundle = '';
/** @type {any} */
let instance;

before(async () => {
	if (skip) return;
	const styles = await Promise.all(
		['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
	);
	page0 = `<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles.join('\n')}</style></head><body></body></html>`;
	bundle = await buildFixture('mount-textarea-steady.js');
	instance = await browser.launch();
});
after(() => instance?.close());

for (const props of configs)
	test(`autoresize height only moves when the line count or the bar does: ${JSON.stringify(props)}`, { skip }, async () => {
		const name = JSON.stringify(props);
		const context = await instance.newContext({ viewport: { width: 420, height: 600 } });
		try {
			const page = await context.newPage();
			await page.setContent(page0);
			await page.addScriptTag({ content: bundle });
			await page.evaluate((/** @type {any} */ p) => {
				const g = /** @type {any} */ (globalThis);
				const { mount, flushSync, Fixture } = g.__fixture;
				mount(Fixture, { target: document.body, props: p });
				flushSync();
				g.__frames = [];
				g.__loops = 0;
				window.addEventListener('error', (e) => {
					if (String(e.message).includes('ResizeObserver')) g.__loops++;
				});
				const tick = () => {
					g.__frames.push(document.getElementById('box')?.getBoundingClientRect().height);
					requestAnimationFrame(tick);
				};
				requestAnimationFrame(tick);
			}, props);
			await page.locator('#msg').focus();
			const sample = () =>
				page.evaluate(
					() =>
						new Promise((resolve) => {
							let n = 0;
							const step = () => {
								if (++n < 4) return requestAnimationFrame(step);
								const g = /** @type {any} */ (globalThis);
								const ta = /** @type {HTMLTextAreaElement} */ (document.getElementById('msg'));
								const cs = getComputedStyle(ta);
								const content = ta.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
								const frames = g.__frames;
								const loops = g.__loops;
								g.__frames = [];
								g.__loops = 0;
								resolve({
									height: document.getElementById('box')?.getBoundingClientRect().height,
									lines: Math.round(content / parseFloat(cs.lineHeight)),
									bar: ta.classList.contains('bar'),
									cap: parseFloat(cs.maxHeight) || Infinity,
									taHeight: ta.offsetHeight,
									frames,
									loops
								});
							};
							requestAnimationFrame(step);
						})
				);
			await sample();
			/** @type {any[]} */
			const steps = [];
			for (const ch of TEXT) {
				await page.keyboard.type(ch);
				steps.push({ ch, ...(await sample()) });
			}
			assert.ok(steps.at(-1).lines >= 3, `${name}: the text wraps past two lines`);
			for (const [i, s] of steps.entries()) {
				assert.equal(s.loops, 0, `${name}: no ResizeObserver loop at char ${i}`);
				assert.deepEqual(new Set(s.frames), new Set([s.height]), `${name}: one painted height at char ${i}`);
				if (i === 0) continue;
				const prev = steps[i - 1];
				assert.ok(s.height >= prev.height, `${name}: appending never shrinks the box (char ${i})`);
				assert.ok(!(prev.bar && !s.bar), `${name}: the bar never drops while appending (char ${i})`);
				if (s.lines === prev.lines && s.bar === prev.bar)
					assert.equal(s.height, prev.height, `${name}: same lines, same height (char ${i})`);
			}
			const last = steps.at(-1);
			await page.keyboard.press('Shift+Enter');
			await page.keyboard.type('x');
			const next = await sample();
			assert.equal(next.lines, last.lines + 1, `${name}: a newline adds a line`);
			if (last.taHeight < last.cap - 1) assert.ok(next.height > last.height, `${name}: a newline grows the box`);
			else assert.equal(next.height, last.height, `${name}: a capped box stays put`);
		} finally {
			await context.close();
		}
	});
