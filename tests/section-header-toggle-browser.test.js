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


test('a long collapsible SectionHeader title stays on one line with an ellipsis, keeps its count and its full name', { skip }, async () => {
	const { instance, page } = await open('mount-section-header-toggle.js', { width: 390, height: 844 });
	try {
		const got = await page.evaluate(() => {
			const toggle = /** @type {HTMLElement} */ (document.querySelector('.sh-toggle'));
			const label = /** @type {HTMLElement} */ (toggle.querySelector('.sh-label'));
			const count = /** @type {HTMLElement} */ (document.querySelector('.sh-count'));
			const host = /** @type {HTMLElement} */ (document.querySelector('.host')).getBoundingClientRect();
			return {
				name: toggle.textContent?.trim(),
				title: label.getAttribute('title'),
				cut: label.scrollWidth > label.clientWidth,
				ellipsis: getComputedStyle(label).textOverflow,
				height: label.getBoundingClientRect().height,
				line: Number.parseFloat(getComputedStyle(label).lineHeight),
				countRight: count.getBoundingClientRect().right,
				countWidth: count.getBoundingClientRect().width,
				hostRight: host.right
			};
		});
		const full = 'Blocked sessions waiting on a reviewer in every region of the fleet';
		assert.equal(got.name, full);
		assert.equal(got.title, full);
		assert.ok(got.cut && got.ellipsis === 'ellipsis', JSON.stringify(got));
		assert.ok(got.height <= got.line * 1.5, `one line: ${JSON.stringify(got)}`);
		assert.ok(got.countWidth > 0 && got.countRight <= got.hostRight + 0.5, `the count stays visible: ${JSON.stringify(got)}`);
	} finally {
		await instance.close();
	}
});

test('on a touch screen the SectionHeader toggle reaches the touch target height and keeps its count beside it', { skip }, async () => {
	const measure = async (/** @type {Record<string, unknown>} */ extra) => {
		const { instance, page } = await open('mount-section-header-toggle.js', { width: 390, height: 844 }, extra);
		try {
			return await page.evaluate(() => {
				const toggle = /** @type {HTMLElement} */ (document.querySelector('.sh-toggle'));
				const r = toggle.getBoundingClientRect();
				const count = /** @type {HTMLElement} */ (document.querySelector('.sh-count')).getBoundingClientRect();
				const probe = document.createElement('div');
				probe.style.height = 'var(--touch-target)';
				document.body.append(probe);
				return { centred: Math.abs((count.top + count.bottom) / 2 - (r.top + r.bottom) / 2) < 2, hit: r.height, target: probe.getBoundingClientRect().height };
			});
		} finally {
			await instance.close();
		}
	};
	const fine = await measure({});
	const touch = await measure({ hasTouch: true, isMobile: true });
	assert.ok(touch.hit >= touch.target - 0.5, `hit area ${JSON.stringify(touch)}`);
	assert.ok(touch.centred && fine.centred, `the count stays level with the toggle: ${JSON.stringify({ fine, touch })}`);
});
