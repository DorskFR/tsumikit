import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';

const PLAYWRIGHT = 'playwright';
const HERE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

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

/** @param {'client' | 'server'} generate @param {string} contents */
const bundle = async (generate, contents) =>
	(
		await esbuild.build({
			stdin: { contents, resolveDir: HERE, loader: 'js' },
			bundle: true,
			write: false,
			format: generate === 'client' ? 'iife' : 'esm',
			platform: generate === 'client' ? 'browser' : 'node',
			conditions: generate === 'client' ? ['svelte', 'browser', 'import'] : ['svelte', 'import'],
			define: { 'import.meta.env.DEV': 'false' },
			plugins: [sveltePlugin({ compilerOptions: { generate, css: 'injected' } })]
		})
	).outputFiles[0].text;

const browser = await chromium();
const skip = browser ? false : 'playwright chromium cannot launch';

const [client, server, styles] = browser
	? await Promise.all([
			bundle('client', `import { hydrate, flushSync } from 'svelte';\nimport Fixture from './KitZeroFixture.svelte';\nglobalThis.__fixture = { hydrate, flushSync, Fixture };`),
			bundle('server', `import { render } from 'svelte/server';\nimport Fixture from './KitZeroFixture.svelte';\nexport { render, Fixture };`).then(
				(code) => import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
			),
			Promise.all(
				['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8'))
			).then((parts) => parts.join('\n'))
		])
	: [null, null, ''];

/**
 * @param {string} which
 * @param {number} width
 * @param {() => unknown} probe
 */
async function staticThenHydrated(which, width, probe) {
	const { head, body } = server.render(server.Fixture, { props: { which } });
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width, height: 800 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style>${head}</head><body>${body}</body></html>`
		);
		const painted = await page.evaluate(probe);
		await page.addScriptTag({ content: client });
		await page.evaluate((/** @type {string} */ w) => {
			const { hydrate, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			hydrate(Fixture, { target: document.body, props: { which: w } });
			flushSync();
		}, which);
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		const hydrated = await page.evaluate(probe);
		const shifts = await page.evaluate(
			() =>
				new Promise((resolve) => {
					new PerformanceObserver((list) => resolve(list.getEntries().length)).observe({ type: 'layout-shift', buffered: true });
					setTimeout(() => resolve(0), 100);
				})
		);
		return { painted, hydrated, shifts };
	} finally {
		await instance.close();
	}
}


test('MasterDetail server render paints the same layout as the hydrated one at 320, 390 and 1440', { skip }, async () => {
	for (const width of [320, 390, 1440]) {
		const got = await staticThenHydrated('master', width, () => {
			const box = (/** @type {string} */ s) => {
				const el = document.querySelector(s);
				if (!el?.getClientRects().length) return null;
				const r = el.getBoundingClientRect();
				return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
			};
			return { md: box('.md'), list: box('.md-list'), detail: box('.md-detail'), empty: box('#empty-text'), back: box('.md-back') };
		});
		const where = `${width}: ${JSON.stringify(got)}`;
		assert.deepEqual(got.painted, got.hydrated, `static paint equals hydrated, ${where}`);
		assert.equal(got.shifts, 0, `no layout shift on hydration, ${where}`);
		const p = /** @type {any} */ (got.painted);
		if (width < 768) {
			assert.equal(p.list[2], p.md[2], `the list takes the whole width, ${where}`);
			assert.equal(p.detail, null, `no detail column on a phone, ${where}`);
		} else {
			assert.ok(p.empty, `the empty detail shows beside the list, ${where}`);
		}
		assert.equal(p.back, null, `no back button without a selection, ${where}`);
	}
});

test('Toolbar server render collapses below collapseBelow exactly like the hydrated one at 320, 390 and 1440', { skip }, async () => {
	for (const width of [320, 390, 1440]) {
		const got = await staticThenHydrated('toolbar', width, () => {
			const box = (/** @type {string} */ s) => {
				const el = document.querySelector(s);
				if (!el?.getClientRects().length) return null;
				const r = el.getBoundingClientRect();
				return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
			};
			const bar = /** @type {HTMLElement} */ (document.querySelector('[data-tsu="Toolbar"]'));
			return {
				bar: box('[data-tsu="Toolbar"]'),
				keep: box('#keep'),
				hide: box('#hide'),
				more: box('.tb-more > *'),
				overflows: bar.scrollWidth > bar.clientWidth
			};
		});
		const where = `${width}: ${JSON.stringify(got)}`;
		assert.deepEqual(got.painted, got.hydrated, `static paint equals hydrated, ${where}`);
		assert.equal(got.shifts, 0, `no layout shift on hydration, ${where}`);
		const p = /** @type {any} */ (got.painted);
		const narrow = width < 544;
		assert.equal(p.hide === null, narrow, `overflow child hidden only when narrow, ${where}`);
		assert.equal(p.more !== null, narrow, `more menu only when narrow, ${where}`);
		assert.equal(p.overflows, false, `the bar never overflows, ${where}`);
	}
});
