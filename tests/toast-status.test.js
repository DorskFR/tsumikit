import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import { JSDOM } from 'jsdom';
import { hasDecl } from './helpers.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const [source, store, index, icons] = await Promise.all(
	[
		'components/molecules/Toaster.svelte',
		'stores/toast.svelte.ts',
		'index.ts',
		'components/atoms/Icon.svelte'
	].map((f) => readFile(new URL(`../src/lib/${f}`, import.meta.url), 'utf8'))
);
const css = source.slice(source.indexOf('<style>'));

const out = await esbuild.build({
	entryPoints: [join(HERE, 'fixtures/mount-toaster-focus.svelte.js')],
	bundle: true,
	write: false,
	format: 'iife',
	platform: 'browser',
	conditions: ['svelte', 'browser', 'import'],
	define: { 'import.meta.env.DEV': 'false' },
	alias: { $lib: join(HERE, '../src/lib') },
	plugins: [
		{
			name: 'stub-sound',
			setup(b) {
				b.onResolve({ filter: /^\$lib\/sound$/ }, () => ({ path: 'stub-sound', namespace: 'stub' }));
				b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
					contents: `export function playSound(name) { globalThis.__played.push(name); }`,
					loader: 'js'
				}));
			}
		},
		sveltePlugin({ compilerOptions: { css: 'injected' } })
	]
});
const bundle = out.outputFiles[0].text;

/** @param {Record<string, unknown>} [props] */
function render(props = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	const w = dom.window;
	w.__played = [];
	w.PointerEvent = class PointerEvent extends w.MouseEvent {
		/** @param {string} type @param {PointerEventInit} [init] */
		constructor(type, init = {}) {
			super(type, init);
			this.pointerId = init.pointerId ?? 1;
			this.pointerType = init.pointerType ?? 'touch';
		}
	};
	w.Element.prototype.setPointerCapture = () => {};
	w.HTMLElement.prototype.showPopover = () => {};
	w.HTMLElement.prototype.hidePopover = () => {};
	w.eval(bundle);
	const { mount, flushSync, Toaster, toasts } = w.__fixture;
	const doc = w.document;
	mount(Toaster, { target: doc.body, props });
	flushSync();
	/** @param {Element} el @param {string} type @param {number} x */
	const pointer = (el, type, x) => {
		el.dispatchEvent(new w.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 4, clientX: x, clientY: 40 }));
		flushSync();
	};
	/** @param {Element} el */
	const swipe = (el) => {
		pointer(el, 'pointerdown', 200);
		pointer(el, 'pointermove', 180);
		pointer(el, 'pointermove', 120);
		pointer(el, 'pointerup', 120);
	};
	const card = () => /** @type {HTMLElement} */ (doc.querySelector('.toast'));
	/** @param {number} id */
	const item = (id) => toasts.items.find((/** @type {{ id: number }} */ t) => t.id === id);
	const cleanup = () => {
		for (const t of [...toasts.items]) toasts.remove(t.id);
		flushSync();
	};
	return { w, doc, toasts, flush: flushSync, pointer, swipe, card, item, cleanup };
}

const glyph = (/** @type {string} */ name) => icons.match(new RegExp(`\\s${name}: '([^']+)'`))?.[1];

test('status() is sticky, one row, info by default, with the detail muted and outside the live announcement', () => {
	const r = render();
	const id = r.toasts.status('Reconnecting to the server…', { detail: 'next retry in 4s' });
	r.flush();
	assert.deepEqual(
		{ ...r.item(id), id: 0 },
		{ id: 0, message: 'Reconnecting to the server…', tone: 'info', duration: 0, action: undefined, pending: false, leaving: false, status: true, busy: false, detail: 'next retry in 4s', placement: undefined }
	);
	const el = r.card();
	assert.equal(el.tagName, 'DIV');
	assert.ok(el.hasAttribute('data-status'));
	assert.ok(el.classList.contains('card-info'));
	assert.equal(el.querySelector('.msg')?.textContent, 'Reconnecting to the server…');
	const detail = el.querySelector('.detail');
	assert.equal(detail?.textContent, 'next retry in 4s');
	assert.equal(detail?.getAttribute('aria-live'), 'off');
	assert.ok(el.querySelector('.toast-text')?.classList.contains('one-row'));
	assert.ok(el.closest('[role="status"][aria-live="polite"]'));
	r.cleanup();
});

test('update() mutates in place: same DOM node, no exit/enter, no repeat sound, detail ticks stay unannounced', () => {
	const r = render();
	const id = r.toasts.status('Connection lost', { tone: 'warn', detail: 'next retry in 3s', action: { label: 'Retry', run() {} } });
	r.toasts.ok('saved', 0);
	r.flush();
	const el = r.card();
	const region = /** @type {HTMLElement} */ (el.parentElement);
	/** @type {MutationRecord[]} */
	const records = [];
	const watcher = new r.w.MutationObserver((list) => records.push(...list));
	watcher.observe(region, { childList: true });
	const played = [...r.w.__played];
	for (const s of [2, 1]) {
		r.toasts.update(id, { detail: `next retry in ${s}s` });
		r.flush();
		assert.equal(r.card(), el, 'same node');
		assert.equal(el.querySelector('.detail')?.textContent, `next retry in ${s}s`);
	}
	r.toasts.update(id, { busy: true, detail: undefined, message: 'Reconnecting…' });
	r.flush();
	assert.equal(r.card(), el);
	assert.equal(el.querySelector('.msg')?.textContent, 'Reconnecting…');
	assert.equal(el.querySelector('.detail'), null, 'an explicit undefined clears the detail');
	assert.ok(el.hasAttribute('data-busy'));
	r.toasts.update(id, { tone: 'info', busy: false, message: 'Back online' });
	r.flush();
	assert.equal(r.card(), el);
	assert.ok(el.classList.contains('card-info'));
	watcher.disconnect();
	assert.deepEqual(records.filter((m) => m.addedNodes.length || m.removedNodes.length), [], 'no row inserted or removed');
	assert.ok(!el.hasAttribute('data-leaving'));
	assert.deepEqual(r.w.__played, played, 'no sound on update');
	r.cleanup();
});

test('update() with a duration arms the timer; 0 makes it sticky again; a dismissed toast ignores updates', async () => {
	const r = render();
	const id = r.toasts.status('Reconnecting…', { busy: true });
	r.toasts.update(id, { message: 'Reconnected', tone: 'ok', busy: false, duration: 30 });
	await new Promise((res) => setTimeout(res, 60));
	assert.equal(r.item(id)?.leaving, true);
	r.toasts.update(id, { message: 'late' });
	assert.equal(r.item(id)?.message, 'Reconnected');
	const sticky = r.toasts.status('Offline', { tone: 'warn', duration: 20 });
	r.toasts.update(sticky, { duration: 0 });
	await new Promise((res) => setTimeout(res, 50));
	assert.equal(r.item(sticky)?.leaving, false);
	r.cleanup();
});

test('a warn toast renders the warning icon and the warn tint, politely', () => {
	const r = render();
	r.toasts.status('Connection lost', { tone: 'warn' });
	r.toasts.show('Disk almost full', { tone: 'warn', duration: 0 });
	r.flush();
	for (const el of r.doc.querySelectorAll('.toast')) {
		assert.ok(el.classList.contains('card-warn'));
		const svg = el.querySelector('.toast-icon svg');
		assert.ok(svg, 'an icon');
		const paths = [...(svg?.querySelectorAll('path') ?? [])].map((p) => p.getAttribute('d')).join('|');
		assert.equal(paths, [...(glyph('warning') ?? '').matchAll(/d="([^"]+)"/g)].map((m) => m[1]).join('|'));
		assert.ok(el.closest('[role="status"]'), 'warn is polite');
	}
	assert.ok(hasDecl(css, '.toaster :global(.toast.card-warn)', 'color', 'var(--warn)'));
	r.cleanup();
});

test('a busy status toast cannot be swiped away and has no close button; once idle it can', () => {
	const r = render();
	const id = r.toasts.status('Reconnecting…', { tone: 'warn', busy: true });
	r.flush();
	const el = r.card();
	assert.equal(el.querySelector('button'), null, 'no close button while busy');
	assert.ok(el.querySelector('.toast-icon [data-tsu="Spinner"]'), 'spinner in the icon slot');
	r.swipe(el);
	assert.equal(r.item(id)?.leaving, false, 'swipe ignored while busy');
	assert.equal(el.style.translate, '');
	r.toasts.update(id, { busy: false });
	r.flush();
	assert.equal(el.querySelector('button')?.getAttribute('aria-label'), 'Dismiss');
	r.swipe(el);
	assert.equal(r.item(id)?.leaving, true, 'idle status swipes away');
	r.cleanup();
});

test('while busy the action reads as pending (aria-busy), not disabled, and does not run', async () => {
	const r = render();
	let runs = 0;
	const id = r.toasts.status('Reconnecting…', { busy: true, action: { label: 'Retry', run: () => void runs++ } });
	r.flush();
	const action = /** @type {HTMLButtonElement} */ (r.card().querySelector('button'));
	assert.equal(action.textContent?.trim(), 'Retry');
	assert.equal(action.getAttribute('aria-busy'), 'true');
	action.click();
	await r.toasts.act(id);
	assert.equal(runs, 0);
	r.cleanup();
});

test("a status toast's action runs in place: pending while it runs, then the toast stays", async () => {
	const r = render();
	/** @type {() => void} */
	let finish = () => {};
	const id = r.toasts.status('Offline', { tone: 'warn', action: { label: 'Retry', run: () => new Promise((res) => (finish = () => res(undefined))) } });
	r.flush();
	const el = r.card();
	const running = r.toasts.act(id);
	r.flush();
	assert.equal(r.item(id)?.pending, true);
	assert.equal(el.querySelector('button')?.getAttribute('aria-busy'), 'true');
	finish();
	await running;
	r.flush();
	assert.equal(r.item(id)?.pending, false);
	assert.equal(r.item(id)?.leaving, false);
	assert.equal(r.card(), el);
	r.cleanup();
});

test("placement: 'top' pins one toast to the top lane without moving the others", () => {
	const r = render();
	r.toasts.status('Reconnecting…', { tone: 'warn', placement: 'top' });
	r.toasts.ok('Saved', 0);
	r.toasts.error('Sync failed', 0);
	r.flush();
	const lane = /** @type {HTMLElement} */ (r.doc.querySelector('.lane-top'));
	assert.equal(lane.parentElement?.getAttribute('data-tsu'), 'Toaster', 'one host');
	assert.deepEqual([...lane.querySelectorAll('.msg')].map((m) => m.textContent), ['Reconnecting…']);
	assert.ok(lane.querySelector('[role="status"] .toast'));
	const main = [...r.doc.querySelectorAll('.toast')].filter((t) => !lane.contains(t));
	assert.deepEqual(main.map((m) => m.querySelector('.msg')?.textContent), ['Saved', 'Sync failed']);
	r.cleanup();

	const top = render({ placement: 'top' });
	top.toasts.status('Reconnecting…', { placement: 'top' });
	top.flush();
	assert.equal(top.doc.querySelector('.lane-top .toast'), null, 'a top Toaster keeps it in its own stack');
	assert.ok(top.card());
	top.cleanup();
});

test('the top lane clears the safe area and --toaster-offset-top and keeps the stack width', () => {
	assert.ok(hasDecl(css, '.lane-top', 'top', 'calc(var(--safe-top) + var(--toaster-offset-top, 0px) + var(--sp-4))'));
	assert.ok(hasDecl(css, '.lane-top', 'position', 'fixed'));
	for (const prop of ['left', 'right', 'margin', 'width', 'max-width']) assert.ok(hasDecl(css, '.lane-top', prop, 'inherit'), prop);
	assert.ok(hasDecl(css, '.lane-top', 'pointer-events', 'none'));
});

test('one-row CSS: the message gives way first; the detail keeps its width up to 40%, then ellipsizes; numbers stay tabular', () => {
	assert.ok(hasDecl(css, '.one-row .msg', 'white-space', 'nowrap'));
	assert.ok(hasDecl(css, '.one-row .msg', 'text-overflow', 'ellipsis'));
	assert.ok(hasDecl(css, '.detail', 'flex', 'none'));
	assert.ok(hasDecl(css, '.detail', 'max-inline-size', '40%'));
	assert.ok(hasDecl(css, '.detail', 'font-variant-numeric', 'tabular-nums'));
	assert.ok(hasDecl(css, '.detail', 'color', 'var(--text-muted)'));
});

test('status/update and their option types are exported', () => {
	assert.match(store, /status\(message: string, opts: ToastStatusOptions = {}\): number/);
	assert.match(store, /update\(id: number, patch: ToastPatch\)/);
	for (const name of ['ToastPatch', 'ToastStatusOptions']) assert.match(index, new RegExp(`type ${name},`), name);
});
