import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import * as esbuild from 'esbuild';
import esbuildSvelte from 'esbuild-svelte';
import { JSDOM } from 'jsdom';

const HERE = dirname(fileURLToPath(import.meta.url));
const OPEN = 'data-popover-open';

const STUB_SOUND = {
	name: 'stub-sound',
	setup(/** @type {import('esbuild').PluginBuild} */ b) {
		b.onResolve({ filter: /(^\$lib\/sound$)|(\/sound(\.ts)?$)/ }, () => ({ path: 'stub-sound', namespace: 'stub' }));
		b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
			contents: `export function playSound(name, allow = true) { if (allow) globalThis.__sounds.push(name); }`,
			loader: 'js'
		}));
	}
};

const bundle = (
	await esbuild.build({
		stdin: {
			contents: `import { flushSync, mount } from 'svelte';
import Fixture from './fixtures/PopoverHoverFocusFixture.svelte';
globalThis.__fixture = { mount, flushSync, Fixture };`,
			resolveDir: HERE,
			loader: 'js'
		},
		bundle: true,
		write: false,
		format: 'iife',
		platform: 'browser',
		conditions: ['svelte', 'browser', 'import'],
		define: { 'import.meta.env.DEV': 'false' },
		alias: { $lib: join(HERE, '../src/lib') },
		plugins: [STUB_SOUND, esbuildSvelte({ compilerOptions: { css: 'injected' } })]
	})
).outputFiles[0].text;

const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {Record<string, unknown>} [props] */
function render(props = {}) {
	const win = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	}).window;
	const proto = win.HTMLElement.prototype;
	proto.showPopover = function () {
		if (this.hasAttribute(OPEN)) return;
		this.setAttribute(OPEN, '');
		this.dispatchEvent(Object.assign(new win.Event('toggle'), { oldState: 'closed', newState: 'open' }));
	};
	proto.hidePopover = function () {
		if (!this.hasAttribute(OPEN)) return;
		this.removeAttribute(OPEN);
		this.dispatchEvent(Object.assign(new win.Event('toggle'), { oldState: 'open', newState: 'closed' }));
	};
	win.document.addEventListener('click', (e) => {
		const invoker = /** @type {Element} */ (e.target).closest('[popovertarget]');
		const target = invoker && win.document.getElementById(invoker.getAttribute('popovertarget') ?? '');
		if (!target) return;
		if (target.hasAttribute(OPEN)) target.hidePopover();
		else target.showPopover();
	});
	/** @type {string[]} */
	const sounds = [];
	Object.assign(win, { __sounds: sounds });
	win.eval(bundle);
	const { mount, flushSync, Fixture } = win.__fixture;
	mount(Fixture, { target: win.document.body, props });
	flushSync();
	const trigger = /** @type {HTMLElement} */ (win.document.getElementById('pop'));
	const panel = /** @type {HTMLElement} */ (
		win.document.getElementById(trigger.getAttribute('popovertarget') ?? '')
	);
	const pointer = (/** @type {Element} */ node, /** @type {string} */ type) => {
		node.dispatchEvent(Object.assign(new win.Event(type), { pointerType: 'mouse' }));
		flushSync();
	};
	const isOpen = () => panel.hasAttribute(OPEN);
	return { win, trigger, panel, pointer, isOpen, sounds, flushSync };
}

test('a hover-opened panel closes after the pointer leaves when nothing inside is focused', async () => {
	const { trigger, panel, pointer, isOpen } = render();
	pointer(trigger, 'pointerenter');
	await wait(20);
	assert.ok(isOpen());
	pointer(trigger, 'pointerleave');
	pointer(panel, 'pointerenter');
	pointer(panel, 'pointerleave');
	await wait(200);
	assert.equal(isOpen(), false);
});

test('a hover-opened panel stays open while focus is inside it and the pointer leaves', async () => {
	const { win, trigger, panel, pointer, isOpen, flushSync } = render();
	pointer(trigger, 'pointerenter');
	await wait(20);
	assert.ok(isOpen());
	pointer(trigger, 'pointerleave');
	pointer(panel, 'pointerenter');
	const field = /** @type {HTMLInputElement} */ (win.document.getElementById('field'));
	field.focus();
	flushSync();
	assert.equal(win.document.activeElement, field);
	pointer(panel, 'pointerleave');
	await wait(200);
	assert.ok(isOpen(), 'typing in the panel is not interrupted');
});

test('focus moving into the panel cancels a pending hover close', async () => {
	const { win, trigger, pointer, isOpen, flushSync } = render();
	pointer(trigger, 'pointerenter');
	await wait(20);
	pointer(trigger, 'pointerleave');
	/** @type {HTMLInputElement} */ (win.document.getElementById('field')).focus();
	flushSync();
	await wait(200);
	assert.ok(isOpen());
});

test('a click-opened panel is not closed by a later pointer pass', async () => {
	const { trigger, panel, pointer, isOpen } = render();
	trigger.click();
	assert.ok(isOpen());
	pointer(trigger, 'pointerenter');
	pointer(trigger, 'pointerleave');
	pointer(panel, 'pointerenter');
	pointer(panel, 'pointerleave');
	await wait(200);
	assert.ok(isOpen());
});

test('a toggle trigger exposes aria-expanded and no aria-pressed', () => {
	const { trigger, flushSync } = render({ variant: 'toggle', openOn: 'click', pressed: true });
	assert.equal(trigger.getAttribute('data-tsu'), 'Popover');
	assert.ok(trigger.classList.contains('on'), 'pressed still tints the chip');
	assert.equal(trigger.hasAttribute('aria-pressed'), false);
	assert.equal(trigger.getAttribute('aria-expanded'), 'false');
	trigger.click();
	flushSync();
	assert.equal(trigger.getAttribute('aria-expanded'), 'true');
	assert.equal(trigger.hasAttribute('aria-pressed'), false);
});

test('a toggle trigger with sound={false} plays nothing on open and close', () => {
	const { trigger, isOpen, sounds } = render({ variant: 'toggle', openOn: 'click', sound: false });
	trigger.click();
	assert.ok(isOpen());
	trigger.click();
	assert.equal(isOpen(), false);
	assert.deepEqual(sounds, []);
});

test('ArrowDown on a toggle trigger opens the panel', () => {
	const { win, trigger, isOpen, flushSync } = render({ variant: 'toggle', openOn: 'click' });
	const e = new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
	trigger.dispatchEvent(e);
	flushSync();
	assert.ok(isOpen());
	assert.equal(e.defaultPrevented, true);
	assert.equal(trigger.getAttribute('aria-expanded'), 'true');
});
