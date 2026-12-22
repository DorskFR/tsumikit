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

const VIEWS = [
	{ width: 320, height: 700, touch: true },
	{ width: 390, height: 844, touch: true },
	{ width: 1280, height: 800, touch: false }
];

/** @param {{ width: number, height: number, touch: boolean, theme: string }} view */
async function openPage({ width, height, touch, theme }) {
	const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
	const page = await context.newPage();
	await page.setContent(
		`<!doctype html><html data-theme="${theme}" data-mode="${theme}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style></head><body style="padding:16px"></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const g = /** @type {any} */ (globalThis);
		const { mount, flushSync, Fixture, props } = g.__fixture;
		const text = 'The agent wants to run a command that changes files outside of the project folder, and it waits for your answer before it goes on with the rest of the work that you gave it this morning.';
		const time = Date.now() - 3 * 60_000;
		const actions = [
			{ id: 'allow', label: 'Allow', variant: 'primary' },
			{ id: 'deny', label: 'Deny', variant: 'danger', requiresConfirm: true },
			{ id: 'later', label: 'Later' }
		];
		g.live = props({
			sheet: 'auto',
			unread: 0,
			dot: true,
			dotLabel: 'new messages',
			dismissable: true,
			logOpen: true,
			items: [
				{ id: 'ask', title: 'Permission to run a command', text, time, tone: 'warning', actions },
				{ id: 'link', title: 'The nightly report is ready to read', text: 'Four pages.', time, tone: 'info', href: '#report', unread: true },
				{ id: 'bare', title: 'Backup finished', time, tone: 'success', href: '#backup' },
				{ id: 'plain', title: 'Token rotated', text: 'Nothing to do.', time }
			]
		});
		mount(Fixture, { target: document.body, props: { live: g.live } });
		flushSync();
	});
	await page.waitForTimeout(100);
	const shot = async (/** @type {string} */ step) => {
		if (!SHOTS) return;
		await mkdir(SHOTS, { recursive: true });
		const clip = step === 'bell' ? { x: 0, y: 0, width: 200, height: 80 } : undefined;
		await page.screenshot({ path: `${SHOTS}/${width}-${theme}-${step}.png`, clip });
	};
	const openPanel = async () => {
		await page.locator('[data-tsu="NotificationCenter"] [aria-haspopup="dialog"]').click();
		await page.waitForTimeout(500);
		await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity), undefined, { timeout: 2000 }).catch(() => {});
	};
	return { context, page, shot, openPanel };
}

/** Boxes and probed hit areas of the first item's controls. @param {any} page */
const controls = (page) =>
	page.evaluate(() => {
		const item = /** @type {HTMLElement} */ (document.querySelector('[data-id="ask"]'));
		const els = [...item.querySelectorAll('.notif-more, .notif-actions > button')];
		return els.map((el) => {
			const r = el.getBoundingClientRect();
			const x = r.left + r.width / 2;
			const y = r.top + r.height / 2;
			const reach = (/** @type {number} */ dx, /** @type {number} */ dy) => {
				let n = 0;
				while (n < 200 && el.contains(document.elementFromPoint(x + dx * (n + 0.5), y + dy * (n + 0.5)))) n += 0.5;
				return n;
			};
			return {
				name: el.textContent?.trim() || el.getAttribute('aria-label'),
				more: el.classList.contains('notif-more'),
				box: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
				hit: { left: x - reach(-1, 0), right: x + reach(1, 0), top: y - reach(0, -1), bottom: y + reach(0, 1) }
			};
		});
	});

/** @typedef {{ left: number, right: number, top: number, bottom: number }} Rect */
/** Free space between two boxes along the axis that separates them. @param {Rect} a @param {Rect} b */
const distance = (a, b) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);

/** @param {any[]} list @param {string} where */
function assertTouch(list, where) {
	for (const c of list) {
		assert.ok(c.box.height >= 43.99 && c.box.width >= 43.99, `${where} ${c.name}: box ${JSON.stringify(c.box)}`);
		for (const side of /** @type {const} */ (['left', 'right', 'top', 'bottom']))
			assert.ok(Math.abs(c.hit[side] - c.box[side]) <= 1.5, `${where} ${c.name}: the target is the box, ${side} ${c.hit[side]} vs ${c.box[side]}`);
	}
	for (const [i, a] of list.entries())
		for (const b of list.slice(i + 1)) {
			const free = distance(a.box, b.box);
			const least = a.more || b.more ? 0 : 11.99;
			assert.ok(free >= least, `${where}: ${a.name} and ${b.name} are ${free}px apart`);
			assert.ok(distance(a.hit, b.hit) >= 0, `${where}: ${a.name} and ${b.name} overlap`);
		}
}

for (const view of VIEWS)
	for (const theme of ['light', 'dark'])
		test(`item actions, confirm pair and Show more at ${view.width}px ${theme}`, { skip }, async () => {
			const { context, page, shot, openPanel } = await openPage({ ...view, theme });
			try {
				await shot('bell');
				await openPanel();
				await shot('panel');
				const rest = await controls(page);
				await page.locator('[data-action="deny"]').click();
				await page.waitForTimeout(150);
				await shot('confirm');
				const pair = await controls(page);
				assert.deepEqual(rest.map((/** @type {any} */ c) => c.name), ['Show more', 'Allow', 'Deny', 'More actions']);
				assert.deepEqual(pair.map((/** @type {any} */ c) => c.name), ['Show more', 'Deny', 'Cancel']);
				if (view.touch) {
					assertTouch(rest, 'actions');
					assertTouch(pair, 'confirm');
				} else {
					const [more, allow, deny] = rest;
					assert.ok(allow.box.height < 36 && more.box.height < 24, 'fine pointers keep the compact row');
					assert.equal(Math.round(deny.box.left - allow.box.right), 8);
				}
				const overflow = await page.evaluate(() => {
					const body = /** @type {HTMLElement} */ (document.querySelector('.nc-body'));
					return body.scrollWidth - body.clientWidth;
				});
				assert.ok(overflow <= 0, `no sideways scroll: ${overflow}`);
			} finally {
				await context.close();
			}
		});

for (const view of VIEWS)
	for (const theme of ['light', 'dark'])
		test(`an item with href looks tappable at ${view.width}px ${theme}`, { skip }, async () => {
			const { context, page, shot, openPanel } = await openPage({ ...view, theme });
			try {
				await openPanel();
				const row = (/** @type {string} */ id) =>
					page.evaluate((/** @type {string} */ id) => {
						const el = /** @type {HTMLElement} */ (document.querySelector(`[data-id="${id}"]`));
						const rect = (/** @type {string} */ s) => {
							const r = el.querySelector(s)?.getBoundingClientRect();
							return r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null;
						};
						return {
							row: /** @type {DOMRect} */ (el.getBoundingClientRect()).toJSON(),
							chevron: rect('.notif-chevron'),
							dismiss: rect('.notif-dismiss button'),
							head: rect('.notif-head'),
							cursor: getComputedStyle(el).cursor,
							textCursor: getComputedStyle(el.querySelector('.notif-text') ?? el).cursor,
							background: getComputedStyle(el).backgroundColor
						};
					}, id);
				for (const id of ['link', 'bare']) {
					const r = await row(id);
					assert.ok(r.chevron && r.dismiss && r.head, `${id}: chevron and dismiss`);
					assert.ok(distance(r.chevron, r.dismiss) >= 6, `${id}: chevron clear of the dismiss target`);
					assert.ok(distance(r.chevron, r.head) >= 8 && distance(r.dismiss, r.head) >= 8, `${id}: both clear of the title row`);
					assert.ok(r.chevron.bottom <= r.row.bottom && r.chevron.right <= r.row.right, `${id}: inside the row`);
					assert.deepEqual([r.cursor, r.textCursor], ['pointer', 'pointer']);
				}
				const plain = await row('plain');
				assert.equal(plain.chevron, null);
				assert.equal(plain.cursor, 'default');

				const before = (await row('link')).background;
				const cdp = await context.newCDPSession(page);
				await cdp.send('DOM.enable');
				await cdp.send('CSS.enable');
				const { root } = await cdp.send('DOM.getDocument');
				const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-id="link"]' });
				await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] });
				assert.notEqual((await row('link')).background, before, 'pressed background');
				await shot('pressed');
			} finally {
				await context.close();
			}
		});

for (const view of VIEWS)
	for (const theme of ['light', 'dark'])
		test(`the bell's dot sits in the count's corner with 3:1 contrast at ${view.width}px ${theme}`, { skip }, async () => {
			const { context, page } = await openPage({ ...view, theme });
			try {
				const centre = (/** @type {string} */ s) =>
					page.evaluate((/** @type {string} */ s) => {
						const r = document.querySelector(s)?.getBoundingClientRect();
						return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width } : null;
					}, s);
				const dot = await centre('.pop-dot, .btn-dot');
				assert.ok(dot && dot.width >= 8, JSON.stringify(dot));
				const ratio = await page.evaluate(() => {
					const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
					const luminance = (/** @type {string} */ colour) => {
						if (!canvas) return 0;
						canvas.fillStyle = colour;
						canvas.fillRect(0, 0, 1, 1);
						const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
						return 0.2126 * r + 0.7152 * g + 0.0722 * b;
					};
					const ink = luminance(getComputedStyle(/** @type {Element} */ (document.querySelector('.pop-dot, .btn-dot'))).backgroundColor);
					const probe = document.body.appendChild(document.createElement('div'));
					return ['--bg', '--bg-elevated', '--bg-elevated-2'].map((name) => {
						probe.style.background = `var(${name})`;
						const ground = luminance(getComputedStyle(probe).backgroundColor);
						return (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
					});
				});
				for (const r of ratio) assert.ok(r >= 3, `contrast ${ratio}`);
				await page.evaluate(() => {
					const g = /** @type {any} */ (globalThis);
					g.live.unread = 2;
					g.__fixture.flushSync();
				});
				const pill = await centre('.pop-count, .btn-count');
				assert.ok(pill && Math.abs(pill.x - dot.x) < 5 && Math.abs(pill.y - dot.y) < 5, `${JSON.stringify(pill)} vs ${JSON.stringify(dot)}`);
				assert.equal(await centre('.pop-dot, .btn-dot'), null);
			} finally {
				await context.close();
			}
		});

for (const view of VIEWS)
	test(`a click anywhere on a row opens it once at ${view.width}px, in the open panel`, { skip }, async () => {
		const { context, page, openPanel } = await openPage({ ...view, theme: 'dark' });
		try {
			await openPanel();
			const opened = () =>
				page.evaluate(() => /** @type {any} */ (globalThis).live.log.filter((/** @type {any[]} */ e) => e[0] === 'itemopen').map((/** @type {any[]} */ e) => e[1]));
			const press = (/** @type {string} */ selector) => {
				const target = page.locator(selector);
				return view.touch ? target.tap({ force: true }) : target.click({ force: true });
			};
			await press('[data-id="link"] .notif-text');
			assert.deepEqual(await opened(), ['link']);
			assert.equal(await page.evaluate(() => location.hash), '#report');
			await press('[data-id="link"] .notif-chevron');
			await press('[data-id="plain"] .notif-text');
			await press('[data-id="link"] a.notif-title');
			assert.deepEqual(await opened(), ['link', 'link', 'plain', 'link']);
			await press('[data-id="plain"] .notif-dismiss button');
			await press('[data-id="ask"] [data-action="deny"]');
			assert.deepEqual(await opened(), ['link', 'link', 'plain', 'link'], 'the controls of a row do not open it');
		} finally {
			await context.close();
		}
	});

test('answering from the keyboard keeps focus in the open popover', { skip }, async () => {
	const { context, page, openPanel } = await openPage({ ...VIEWS[2], theme: 'dark' });
	try {
		await openPanel();
		await page.evaluate(() => {
			const g = /** @type {any} */ (globalThis);
			g.live.answer = (/** @type {any[]} */ list, /** @type {string} */ id) => list.filter((i) => i.id !== id);
			g.__fixture.flushSync();
		});
		await page.locator('[data-action="allow"]').focus();
		await page.keyboard.press('Enter');
		await page.waitForTimeout(100);
		const at = () => page.evaluate(() => document.activeElement?.getAttribute('data-id'));
		assert.equal(await at(), 'link');
		await page.keyboard.press('ArrowDown');
		assert.equal(await at(), 'bare');
	} finally {
		await context.close();
	}
});
