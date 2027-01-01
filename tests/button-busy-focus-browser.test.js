import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { openPages, skip } from './helpers/browser.js';

const NAMES = { save: 'Button', icon: 'IconButton', pay: 'link Button' };

for (const id of /** @type {const} */ (['save', 'icon', 'pay']))
	test(`focus stays on a ${NAMES[id]} across loading true -> false, clicks ignored while busy`, { skip }, async () => {
		const bundle = await buildFixture('ButtonBusyMount.svelte.js');
		const instance = openPages();
		try {
			const page = await instance.newPage();
			await page.setContent('<!doctype html><html><head></head><body></body></html>');
			await page.addScriptTag({ content: bundle });
			await page.evaluate(() => {
				const w = /** @type {any} */ (globalThis);
				const { mount, flushSync, Fixture, props } = w.__fixture;
				w.__log = [];
				w.__props = props({ onclick: (/** @type {string} */ id) => w.__log.push(id) });
				mount(Fixture, { target: document.body, props: w.__props });
				flushSync();
			});
			const set = (/** @type {Record<string, unknown>} */ patch) =>
				page.evaluate((/** @type {Record<string, unknown>} */ p) => {
					const w = /** @type {any} */ (globalThis);
					Object.assign(w.__props, p);
					w.__fixture.flushSync();
				}, patch);
			const state = () =>
				page.evaluate((/** @type {string} */ id) => {
					const el = /** @type {HTMLButtonElement} */ (document.getElementById(id));
					return {
						focused: document.activeElement === el,
						disabled: el.disabled,
						ariaDisabled: el.getAttribute('aria-disabled'),
						ariaBusy: el.getAttribute('aria-busy'),
						href: el.getAttribute('href'),
						hash: location.hash,
						log: [.../** @type {any} */ (globalThis).__log]
					};
				}, id);

			await page.focus(`#${id}`);
			assert.equal((await state()).focused, true);

			await set({ loading: true });
			await page.waitForTimeout(50);
			let s = await state();
			assert.deepEqual(
				{ focused: s.focused, disabled: !!s.disabled, ariaDisabled: s.ariaDisabled, ariaBusy: s.ariaBusy },
				{ focused: true, disabled: false, ariaDisabled: 'true', ariaBusy: 'true' }
			);
			if (id === 'pay') assert.equal(s.href, '#paid', 'a busy link keeps its href');

			await page.keyboard.press('Enter');
			await page.keyboard.press('Space');
			await page.click(`#${id}`, { force: true });
			s = await state();
			assert.deepEqual(s.log, [], 'busy button ignores Enter, Space, click and does not submit its form');
			assert.equal(s.hash, '', 'a busy link does not navigate');
			assert.equal(s.focused, true);

			await set({ loading: false });
			await page.waitForTimeout(50);
			s = await state();
			assert.equal(s.focused, true, 'focus survives loading -> false');
			assert.equal(s.ariaDisabled, null);
			assert.equal(s.ariaBusy, null);
			await page.keyboard.press('Enter');
			assert.ok((await state()).log.includes(id), 'clickable again');

			await set({ disabled: true });
			s = await state();
			if (id === 'pay') assert.equal(s.href, null, 'the disabled prop still drops the href');
			else assert.equal(s.disabled, true, 'the disabled prop keeps native disabled');
		} finally {
			await instance.close();
		}
	});

for (const id of /** @type {const} */ (['save', 'icon', 'pay']))
	test(`a loading ${NAMES[id]} shows its spinner alone, then its content again`, { skip }, async () => {
		const bundle = await buildFixture('ButtonBusyMount.svelte.js');
		const instance = openPages();
		try {
			const page = await instance.newPage();
			await page.setContent('<!doctype html><html><head></head><body></body></html>');
			await page.addScriptTag({ content: bundle });
			await page.evaluate(() => {
				const w = /** @type {any} */ (globalThis);
				w.__props = w.__fixture.props({ loading: true });
				w.__fixture.mount(w.__fixture.Fixture, { target: document.body, props: w.__props });
				w.__fixture.flushSync();
			});
			const seen = () =>
				page.evaluate(
					(/** @type {string} */ id) =>
						[.../** @type {HTMLElement} */ (document.getElementById(id)).children]
							.filter((el) => getComputedStyle(el).opacity !== '0')
							.map((el) => (el.classList.contains('btn-spinner') ? 'spinner' : 'content')),
					id
				);
			await page.waitForSelector(`#${id} .btn-spinner`, { state: 'attached' });
			assert.deepEqual(await seen(), ['spinner']);
			await page.evaluate(() => {
				const w = /** @type {any} */ (globalThis);
				w.__props.loading = false;
				w.__fixture.flushSync();
			});
			await page.waitForSelector(`#${id} .btn-spinner`, { state: 'detached' });
			assert.deepEqual(await seen(), ['content']);
		} finally {
			await instance.close();
		}
	});

test('a caller-set aria-disabled Button gets no hover styling', { skip }, async () => {
	const bundle = await buildFixture('ButtonBusyMount.svelte.js');
	const instance = openPages();
	try {
		const page = await instance.newPage();
		await page.setContent('<!doctype html><html><head></head><body></body></html>');
		await page.addScriptTag({ content: bundle });
		await page.evaluate(() => {
			const { mount, flushSync, Fixture, props } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body, props: props({}) });
			flushSync();
		});
		const underline = async (/** @type {string} */ id) => {
			await page.hover(`#${id}`);
			return page.evaluate((/** @type {string} */ i) => getComputedStyle(/** @type {HTMLElement} */ (document.getElementById(i))).textDecorationLine, id);
		};
		assert.equal(await underline('lk-on'), 'underline', 'an enabled link Button underlines on hover');
		assert.equal(await underline('lk-off'), 'none', 'an aria-disabled one does not');
	} finally {
		await instance.close();
	}
});

test('Button skips the click sound when the caller sets aria-disabled', async () => {
	const { readFile } = await import('node:fs/promises');
	const src = await readFile(new URL('../src/lib/components/atoms/Button.svelte', import.meta.url), 'utf8');
	assert.match(src, /const ariaOff = rest\['aria-disabled'\] === true \|\| rest\['aria-disabled'\] === 'true';\s*if \(!ariaOff\) playSound\('click', sound\);/);
	assert.doesNotMatch(src, /:hover(:focus-visible)?:not\(:disabled\)/, 'every hover rule also excludes aria-disabled');
});
