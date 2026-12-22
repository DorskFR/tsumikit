import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import test, { after } from 'node:test';
import { buildFixture } from './fixtures/build.mjs';

const PLAYWRIGHT = 'playwright';
const SHOTS = process.env.NC_SHOTS;
/** @type {any} */
let browser;
try {
	browser = await (await import(PLAYWRIGHT)).chromium.launch();
} catch {}
const skip = browser ? false : 'playwright chromium cannot launch';
const [bundle, styles] = browser
	? await Promise.all([
			buildFixture('mount-notification.svelte.js'),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: ['', ''];
after(() => browser?.close());

/** @param {{ width: number, height: number, touch: boolean, theme: string, bell?: boolean }} view */
async function openCentre({ width, height, touch, theme, bell = true }) {
	const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
	const page = await context.newPage();
	await page.setContent(
		`<!doctype html><html data-theme="${theme}" data-mode="${theme}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style></head><body style="padding:16px"></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate((/** @type {boolean} */ bell) => {
		const g = /** @type {any} */ (globalThis);
		const { mount, flushSync, Fixture, props } = g.__fixture;
		const list = (/** @type {string} */ id, /** @type {number} */ n) =>
			Array.from({ length: n }, (_, i) => ({
				id: `${id}${i}`,
				title: `${id === 'w' ? 'Deploy approval' : 'Weekly report'} #${i + 1} with a title that is too long for a narrow phone`,
				text: 'Requested by the release pipeline.',
				time: Date.now() - i * 60_000,
				unread: true,
				tone: 'info'
			}));
		const itemsByTab = /** @type {Record<string, any[]>} */ ({ waiting: list('w', 12), news: list('n', 12), done: [] });
		g.seen = [];
		g.live = props({
			bell,
			sheet: 'auto',
			markAll: false,
			tabs: [
				{ id: 'waiting', label: 'Waiting', count: 12 },
				{ id: 'news', label: 'News', count: 12 },
				{ id: 'done', label: 'Done' }
			],
			itemsByTab,
			items: itemsByTab.waiting,
			unread: 12,
			onvisible: (/** @type {string} */ id) => g.seen.push(id)
		});
		mount(Fixture, { target: document.body, props: { live: g.live } });
		flushSync();
		g.live.open = true;
		flushSync();
	}, bell);
	await page.waitForTimeout(500);
	await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity), undefined, { timeout: 2000 }).catch(() => {});
	return { context, page };
}

const measure = (/** @type {any} */ page) =>
	page.evaluate(() => {
		const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
		const strip = q('.nc-tabs').getBoundingClientRect();
		const body = q('.nc-body');
		const scroller = body.scrollHeight > body.clientHeight + 1 ? body : (body.closest('.panel-body') ?? body);
		return {
			width: strip.width,
			fromHead: strip.top - q('.nc-head').getBoundingClientRect().top,
			height: strip.height,
			scrollTop: scroller.scrollTop,
			scrollable: scroller.scrollHeight > scroller.clientHeight + 1,
			overflow: document.documentElement.scrollWidth - innerWidth,
			inside: strip.left >= 0 && strip.right <= innerWidth,
			focused: document.activeElement?.getAttribute('role') === 'tab' ? document.activeElement.textContent?.trim() : null
		};
	});

const scrollDown = (/** @type {any} */ page) =>
	page.evaluate(() => {
		for (const el of document.querySelectorAll('.nc-body, .panel-body')) el.scrollTop = 200;
	});

for (const view of [
	{ name: 'phone', width: 390, height: 844, touch: true },
	{ name: 'narrow', width: 320, height: 640, touch: true },
	{ name: 'desktop', width: 1280, height: 800, touch: false },
	{ name: 'side', width: 1280, height: 800, touch: false, bell: false }
])
	for (const theme of ['light', 'dark'])
		test(`tabs in the ${view.name} panel, ${theme}: the strip holds still, the list restarts at the top`, { skip }, async () => {
			const { context, page } = await openCentre({ ...view, theme });
			try {
				const shot = async (/** @type {string} */ step) => {
					if (!SHOTS) return;
					await mkdir(SHOTS, { recursive: true });
					await page.waitForTimeout(400);
					await page.screenshot({ path: `${SHOTS}/tabs-${view.name}-${theme}-${step}.png` });
				};
				await shot('full');
				const first = await measure(page);
				assert.ok(first.inside && first.overflow <= 0, JSON.stringify(first));
				assert.ok(first.scrollable, 'the list scrolls');
				const reachable = await page.evaluate(() => {
					const tab = /** @type {HTMLElement} */ (document.querySelectorAll('[role=tab]')[1]);
					const r = tab.getBoundingClientRect();
					const x = r.left + r.width / 2;
					let n = 0;
					for (let y = r.top - 30; y < r.bottom + 30; y++) if (document.elementFromPoint(x, y)?.closest('[role=tab]') === tab) n++;
					return { height: n, width: r.width };
				});
				if (view.touch) assert.ok(reachable.height >= 44 && reachable.width >= 44, `tab target ${JSON.stringify(reachable)}`);

				await scrollDown(page);
				assert.equal((await measure(page)).scrollTop, 200);
				const press = (/** @type {number} */ i) => {
					const tab = page.locator('[role=tab]').nth(i);
					return view.touch ? tab.tap() : tab.click();
				};
				await press(1);
				await page.waitForTimeout(150);
				const second = await measure(page);
				assert.equal(second.scrollTop, 0);
				assert.match(second.focused ?? '', /News/);

				await press(2);
				await page.waitForTimeout(150);
				await page.evaluate(() => {
					const g = /** @type {any} */ (globalThis);
					g.live.clearAll = true;
					g.__fixture.flushSync();
				});
				const empty = await measure(page);
				for (const key of /** @type {const} */ (['width', 'fromHead', 'height']))
					assert.ok(Math.abs(empty[key] - first[key]) < 0.5, `${key}: ${first[key]} then ${empty[key]}`);
				await shot('empty');

				await page.keyboard.press('Escape');
				assert.equal(await page.evaluate(() => /** @type {any} */ (globalThis).live.open), false);
			} finally {
				await context.close();
			}
		});

for (const touch of [false, true])
	test(`onvisible reports each tab's items once per open (${touch ? 'sheet' : 'popover'})`, { skip }, async () => {
		const { context, page } = await openCentre({ width: touch ? 390 : 1280, height: 800, touch, theme: 'dark' });
		try {
			const seen = () => page.evaluate(() => [.../** @type {any} */ (globalThis).seen]);
			const start = await seen();
			assert.ok(start.includes('w0') && !start.includes('w11'), `the first screen only: ${start}`);
			await page.locator('[role=tab][aria-selected=true]').focus();
			await page.keyboard.press('ArrowRight');
			await page.waitForTimeout(150);
			const news = (await seen()).slice(start.length);
			assert.ok(news.includes('n0') && news.every((/** @type {string} */ id) => id.startsWith('n')), `${news}`);
			await page.keyboard.press('ArrowLeft');
			await page.waitForTimeout(150);
			const all = await seen();
			assert.equal(new Set(all).size, all.length, `no id twice: ${all}`);
			assert.equal(all.length, start.length + news.length);
		} finally {
			await context.close();
		}
	});
