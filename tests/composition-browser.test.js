import assert from 'node:assert/strict';
import test from 'node:test';
import { inlineAt, planActions } from '../src/lib/components/organisms/action-plan.ts';
import { CASES, WIDTHS, actions, primary } from './fixtures/composition/cases.js';
import { client, page as staticPage, server, styles } from './fixtures/composition/render.mjs';
import { browser, openPages, skip } from './helpers/browser.js';

const [ssr, css, bundle] = browser ? await Promise.all([server(), styles(), client()]) : [];

/** @typedef {{ rows: number, overflow: number, slots: number, more: boolean, bar: number, titles: number, wide: boolean, gutter: number, art?: number, artRight?: number, title: number, heading: number, list: number }} Measured */

/** Serialised into the page: must not close over anything in this file. */
function measure() {
	const bar = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="Toolbar"]'));
	const box = (/** @type {Element | null} */ el) => el?.getBoundingClientRect();
	const shown = (/** @type {Element} */ el) => el.getClientRects().length > 0;
	const controls = [...bar.children].filter(shown);
	const h1 = /** @type {HTMLElement} */ (document.querySelector('h1'));
	const title = h1.textContent ?? '';
	const column = /** @type {HTMLElement} */ (document.querySelector('.ps-column'));
	const art = box(document.querySelector('.dh-art'));
	return {
		rows: new Set(controls.map((el) => Math.round(el.getBoundingClientRect().top))).size,
		overflow: Math.max(...controls.map((el) => el.getBoundingClientRect().right)) - bar.getBoundingClientRect().right,
		slots: [...bar.querySelectorAll('[data-ab-slot]')].filter(shown).length,
		more: [...bar.querySelectorAll('[aria-haspopup="menu"]')].some(shown),
		bar: /** @type {DOMRect} */ (box(document.querySelector('[data-tsu="ActionBar"]'))).width,
		titles: [...document.body.querySelectorAll('*')].filter((el) => shown(el) && el.children.length === 0 && el.textContent?.trim() === title).length,
		wide: getComputedStyle(/** @type {Element} */ (document.querySelector('.dh-body'))).display === 'grid',
		gutter: column.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(column).paddingLeft),
		art: art?.left,
		artRight: art?.right,
		title: h1.getBoundingClientRect().left,
		heading: /** @type {DOMRect} */ (box(document.querySelector('[data-fixture="tracks"] h2'))).left,
		list: /** @type {DOMRect} */ (box(document.querySelector('[data-fixture="tracks"] li'))).left
	};
}

/** @param {Measured} m */
function misaligned(m) {
	const off = (/** @type {number | undefined} */ x) => x !== undefined && Math.abs(x - m.gutter) > 0.5;
	const bad = [];
	if (off(m.art)) bad.push(`artwork at ${m.art}`);
	if (off(m.heading)) bad.push(`section heading at ${m.heading}`);
	if (off(m.list)) bad.push(`list at ${m.list}`);
	if (m.wide && m.artRight !== undefined ? m.title <= m.artRight : off(m.title)) bad.push(`title at ${m.title}`);
	return bad;
}

/** @param {Record<string, unknown>} props */
const html = (props) => {
	const out = ssr.render(ssr.Page, { props });
	return staticPage(String(props.name), out.head, out.body, /** @type {string} */ (css));
};

test('static render, no script: one action row, no overflow, title once, everything on the shell gutter, inline set = plan', { skip }, async () => {
	const instance = openPages();
	try {
		const page = await instance.newPage({ javaScriptEnabled: false });
		const problems = [];
		for (const c of CASES) {
			const plan = planActions(primary([]), actions(c.secondary, []));
			await page.setContent(html({ name: c.name }));
			for (const vw of WIDTHS) {
				await page.setViewportSize({ width: vw, height: 900 });
				/** @type {Measured} */
				const m = await page.evaluate(measure);
				const at = `${c.name} @${vw}`;
				if (m.rows !== 1) problems.push(`${at}: ${m.rows} action rows`);
				if (m.overflow > 0.5) problems.push(`${at}: actions overflow the bar by ${m.overflow}px`);
				if (m.titles !== 1) problems.push(`${at}: title shown ${m.titles} times`);
				const expected = inlineAt(plan, m.bar / 16);
				if (m.slots !== expected) problems.push(`${at}: ${m.slots} inline, plan says ${expected} at ${m.bar}px`);
				if (m.more !== expected < c.secondary) problems.push(`${at}: More ${m.more ? 'shown' : 'hidden'}`);
				for (const bad of misaligned(m)) problems.push(`${at}: ${bad} (gutter ${m.gutter})`);
			}
		}
		assert.deepEqual(problems, []);
	} finally {
		await instance.close();
	}
});

test('a nested Container is neutralised, while a section that adds its own inset is caught', { skip }, async () => {
	const instance = openPages();
	try {
		const page = await instance.newPage({ javaScriptEnabled: false });
		for (const vw of [390, 1440]) {
			await page.setViewportSize({ width: vw, height: 900 });
			await page.setContent(html({ name: 'short-3', inset: 'container' }));
			assert.deepEqual(misaligned(await page.evaluate(measure)), [], `nested Container @${vw}`);
			await page.setContent(html({ name: 'short-3', inset: 'raw' }));
			const bad = misaligned(await page.evaluate(measure));
			assert.ok(bad.some((b) => b.startsWith('list')) && bad.some((b) => b.startsWith('section heading')), `raw inset @${vw}: ${bad}`);
		}
	} finally {
		await instance.close();
	}
});

/** @param {any} page */
async function mountCase(page, /** @type {string} */ name) {
	await page.setContent(`<!doctype html><html lang="en" data-theme="dark" data-mode="dark"><head><style>${css}</style></head><body></body></html>`);
	await page.addScriptTag({ content: bundle });
	await page.evaluate((/** @type {string} */ n) => {
		const w = /** @type {any} */ (globalThis);
		w.__log = [];
		const { mount, flushSync, Fixture } = w.__fixture;
		mount(Fixture, { target: document.body, props: { name: n, log: w.__log } });
		flushSync();
	}, name);
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** @param {any} page */
const log = (page) => page.evaluate(() => [.../** @type {any} */ (globalThis).__log]);

test('every action stays reachable exactly once: More fires each callback, keys reach every enabled action, disabled stays inert', { skip }, async () => {
	const instance = openPages();
	try {
		for (const vw of [390, 1440]) {
			const page = await instance.newPage({ viewport: { width: vw, height: 900 } });
			await mountCase(page, 'short-8');
			const all = actions(8, []);
			const inline = await page.$$eval('[data-ab-slot]', (/** @type {Element[]} */ els) => els.filter((e) => e.getClientRects().length > 0).map((e) => e.getAttribute('data-action')));
			const hidden = all.map((a) => a.id).filter((id) => !inline.includes(id));
			assert.ok(hidden.length > 0 && inline.length > 0, `@${vw}: ${inline} inline, ${hidden} in More`);

			const more = page.locator('[data-tsu="Toolbar"] [aria-haspopup="menu"]');
			await more.click();
			await page.waitForSelector(':popover-open [data-action]');
			const listed = await page.$$eval(':popover-open [data-action]', (/** @type {Element[]} */ els) => els.map((e) => e.getAttribute('data-action')));
			assert.deepEqual(listed, hidden, `@${vw}: More lists exactly the actions not shown inline`);
			await page.keyboard.press('Escape');

			for (const a of all.filter((x) => hidden.includes(x.id))) {
				await more.click();
				await page.waitForSelector(':popover-open [data-action]');
				const row = page.locator(`:popover-open [data-action="${a.id}"]`);
				const target = (await row.getAttribute('role')) === 'none' ? row.locator('[role="menuitem"]') : row;
				const before = (await log(page)).length;
				if (a.disabled) {
					assert.equal(await target.isDisabled(), true, `${a.id} disabled in More`);
					await target.click({ force: true });
					assert.equal((await log(page)).length, before, `${a.id} fired while disabled`);
					await page.keyboard.press('Escape');
				} else {
					await target.click();
					assert.equal((await log(page)).at(-1), a.id, `@${vw}: choosing ${a.id} from More`);
				}
			}

			for (const a of all.filter((x) => inline.includes(x.id))) {
				const el = page.locator(`[data-tsu="Toolbar"] [data-action="${a.id}"]`);
				const before = (await log(page)).length;
				if (a.disabled) {
					assert.equal(await el.isDisabled(), true);
					await el.click({ force: true });
					assert.equal((await log(page)).length, before, `${a.id} fired while disabled`);
				} else {
					await el.click();
					assert.equal((await log(page)).at(-1), a.id);
				}
			}

			await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.blur());
			await page.keyboard.press('Tab');
			const focused = () => page.evaluate(() => {
				const el = document.activeElement;
				return el?.closest('[data-action]')?.getAttribute('data-action') ?? (el?.getAttribute('aria-haspopup') === 'menu' ? 'more' : el?.tagName);
			});
			const ring = [await focused()];
			for (let i = 0; i < 12; i++) {
				await page.keyboard.press('ArrowRight');
				const f = await focused();
				if (f === ring[0]) break;
				ring.push(f);
			}
			const enabled = (/** @type {string[]} */ ids) => ids.filter((id) => !all.find((a) => a.id === id)?.disabled);
			const start = ring.indexOf('play');
			assert.deepEqual([...ring.slice(start), ...ring.slice(0, start)], ['play', ...enabled(inline), 'more'], `@${vw}: arrow keys walk every enabled control once`);
			while ((await focused()) !== 'more') await page.keyboard.press('ArrowRight');

			await page.keyboard.press('Enter');
			await page.waitForSelector(':popover-open [data-action]');
			await page.waitForFunction(() => document.activeElement?.closest(':popover-open'));
			const menuRing = [await focused()];
			for (let i = 0; i < 10; i++) {
				await page.keyboard.press('ArrowDown');
				const f = await focused();
				if (f === menuRing[0]) break;
				menuRing.push(f);
			}
			assert.deepEqual(menuRing, enabled(hidden), `@${vw}: arrow keys reach every enabled More item`);
			await page.keyboard.press('End');
			const last = await focused();
			assert.equal(last, menuRing.at(-1));
			await page.keyboard.press('Enter');
			assert.equal((await log(page)).at(-1), last, `@${vw}: Enter activates ${last}`);
			await page.close();
		}
	} finally {
		await instance.close();
	}
});

test('the main action\'s icon and label share the button\'s middle, at every font size', { skip }, async () => {
	const instance = openPages();
	try {
		const page = await instance.newPage({ viewport: { width: 1000, height: 900 } });
		await page.setContent(html({ name: 'short-8' }));
		for (const size of [13, 15, 18]) {
			const off = await page.evaluate((/** @type {number} */ px) => {
				const button = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="ActionBar"] .btn-primary'));
				button.style.fontSize = `${px}px`;
				const middle = (/** @type {DOMRect} */ r) => r.top + r.height / 2;
				const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
				let text = walker.nextNode();
				while (text && !text.textContent?.trim()) text = walker.nextNode();
				const range = document.createRange();
				range.selectNodeContents(/** @type {Node} */ (text));
				const centre = middle(button.getBoundingClientRect());
				const icon = /** @type {Element} */ (button.querySelector('svg'));
				return [middle(range.getBoundingClientRect()) - centre, middle(icon.getBoundingClientRect()) - centre];
			}, size);
			for (const d of off) assert.ok(Math.abs(d) <= 0.5, `${size}px: label and icon off the middle by ${off.join(' and ')}`);
		}
	} finally {
		await instance.close();
	}
});
