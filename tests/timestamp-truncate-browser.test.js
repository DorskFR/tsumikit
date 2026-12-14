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

/** @param {string} entry @param {Record<string, unknown>} [context] */
async function open(entry, context = {}) {
	const [bundle, styles] = await Promise.all([
		buildFixture(entry),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	const page = await (await instance.newContext({ viewport: { width: 800, height: 900 }, ...context })).newPage();
	await page.setContent(
		`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	return { page, close: () => instance.close() };
}

test('a Timestamp trigger stays on one line and ellipsizes in a narrow flex row and in running text; its name keeps the full value', { skip }, async () => {
	const { page, close } = await open('TimestampTruncateMount.js');
	try {
		const got = await page.evaluate(() =>
			['flex', 'inline'].map((id) => {
				const box = /** @type {HTMLElement} */ (document.getElementById(id));
				const trigger = /** @type {HTMLElement} */ (box.querySelector('[data-tsu="Popover"]'));
				const time = /** @type {HTMLElement} */ (box.querySelector('time'));
				const r = trigger.getBoundingClientRect();
				const lh = parseFloat(getComputedStyle(time).lineHeight);
				return {
					id,
					oneLine: [...time.getClientRects()].every((c, _, all) => Math.abs(c.top - all[0].top) < lh / 2) && r.height < 2 * lh,
					inside: r.right <= box.getBoundingClientRect().right + 0.5,
					cut: trigger.scrollWidth > trigger.clientWidth,
					ellipsis: getComputedStyle(trigger).textOverflow,
					name: trigger.getAttribute('aria-label')
				};
			})
		);
		for (const t of got) {
			assert.ok(t.oneLine && t.inside, JSON.stringify(t));
			assert.ok(t.cut && t.ellipsis === 'ellipsis', `ellipsized ${JSON.stringify(t)}`);
			assert.match(String(t.name), /2026-06-14T07:30:00/, `full value in the accessible name ${JSON.stringify(t)}`);
		}
		await page.focus('#modes [data-tsu="Popover"]');
		await page.keyboard.press('Enter');
		await page.waitForSelector('.ts-mode');
		const modes = await page.evaluate(() =>
			[...document.querySelectorAll('.ts-mode')].map((b) => {
				const cs = getComputedStyle(b);
				return { title: b.getAttribute('title'), text: b.textContent?.trim(), ws: cs.whiteSpace, to: cs.textOverflow };
			})
		);
		assert.equal(modes.length, 6);
		for (const m of modes) assert.ok(m.title === m.text && m.ws === 'nowrap' && m.to === 'ellipsis', JSON.stringify(m));
	} finally {
		await close();
	}
});
