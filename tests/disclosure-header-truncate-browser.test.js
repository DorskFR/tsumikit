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

/** @param {string} entry @param {{ width: number, height: number }} viewport @param {Record<string, unknown>} [extra] */
async function open(entry, viewport, extra = {}) {
	const [bundle, styles] = await Promise.all([
		buildFixture(entry),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	const page = await instance.newPage({ viewport, ...extra });
	await page.setContent(
		`<!doctype html><html lang="en" data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		mount(Fixture, { target: document.body });
		flushSync();
	});
	return { instance, page };
}

test('a long Disclosure or Accordion header stays on one line, ends in an ellipsis and keeps its full accessible name', { skip }, async () => {
	const { instance, page } = await open('mount-disclosure-header.js', { width: 390, height: 844 });
	try {
		const got = await page.evaluate(() =>
			Array.from(document.querySelectorAll('.disclosure__button'), (b) => {
				const header = /** @type {HTMLElement} */ (b.querySelector('.disclosure__header'));
				const text = /** @type {HTMLElement} */ (header.querySelector('.title, .acc-title'));
				const line = Number.parseFloat(getComputedStyle(text).lineHeight) || text.getBoundingClientRect().height;
				const dot = header.querySelector('[data-tsu="Dot"]');
				const badge = header.querySelector('[data-tsu="Badge"]');
				return {
					name: b.textContent?.replace(/\s+/g, ' ').trim(),
					textHeight: text.getBoundingClientRect().height,
					line,
					cut: text.scrollWidth > text.clientWidth,
					ellipsis: getComputedStyle(text).textOverflow,
					inside: header.getBoundingClientRect().right <= b.getBoundingClientRect().right + 0.5,
					dot: dot ? dot.getBoundingClientRect().width : null,
					badge: badge ? badge.getBoundingClientRect().right <= header.getBoundingClientRect().right + 0.5 : null,
					title: text.getAttribute('title')
				};
			})
		);
		assert.equal(got.length, 3, JSON.stringify(got));
		for (const h of got) {
			assert.ok(h.name?.includes('Quarterly infrastructure review notes for every region and every on-call rotation'), JSON.stringify(h));
			assert.ok(h.textHeight <= h.line * 1.5, `one line: ${JSON.stringify(h)}`);
			assert.ok(h.cut && h.ellipsis === 'ellipsis', `truncated with an ellipsis: ${JSON.stringify(h)}`);
			assert.ok(h.inside, `the header stays inside its button: ${JSON.stringify(h)}`);
		}
		assert.ok(got[0].dot && got[0].dot > 0, `the status dot keeps its size: ${JSON.stringify(got[0])}`);
		assert.equal(got[0].badge, true, `the badge stays inside the header: ${JSON.stringify(got[0])}`);
		assert.equal(got[1].title, 'Quarterly infrastructure review notes for every region and every on-call rotation');
	} finally {
		await instance.close();
	}
});

test('on a touch screen a compact or flush Disclosure header row is at least the touch target tall', { skip }, async () => {
	const { instance, page } = await open('mount-disclosure-header.js', { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
	try {
		const got = await page.evaluate(() => {
			const probe = document.createElement('div');
			probe.style.height = 'var(--touch-target)';
			document.body.append(probe);
			return {
				target: probe.getBoundingClientRect().height,
				heights: Array.from(document.querySelectorAll('.disclosure__button'), (b) => b.getBoundingClientRect().height)
			};
		});
		for (const h of got.heights) assert.ok(h >= got.target - 0.5, JSON.stringify(got));
	} finally {
		await instance.close();
	}
});
