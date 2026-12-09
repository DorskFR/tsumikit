import assert from 'node:assert/strict';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import * as esbuild from 'esbuild';
import esbuildSvelte from 'esbuild-svelte';
import { JSDOM } from 'jsdom';
import { POPOVER_OPEN, installPopover } from './helpers/popover.js';

const HERE = dirname(fileURLToPath(import.meta.url));

const STUB_SOUND = {
	name: 'stub-sound',
	setup(/** @type {import('esbuild').PluginBuild} */ b) {
		b.onResolve({ filter: /(^#lib\/sound\.js$)|(\/sound(\.ts)?$)/ }, () => ({ path: 'stub-sound', namespace: 'stub' }));
		b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
			contents: 'export function playSound() {}',
			loader: 'js'
		}));
	}
};

const bundle = (
	await esbuild.build({
		stdin: {
			contents: `import { flushSync, mount } from 'svelte';
import Timestamp from '../src/lib/components/molecules/Timestamp.svelte';
globalThis.__fixture = { mount, flushSync, Timestamp };`,
			resolveDir: HERE,
			loader: 'js'
		},
		bundle: true,
		write: false,
		format: 'iife',
		platform: 'browser',
		conditions: ['svelte', 'browser', 'import'],
		define: { 'import.meta.env.DEV': 'false' },
		plugins: [STUB_SOUND, esbuildSvelte({ compilerOptions: { css: 'injected' } })]
	})
).outputFiles[0].text;

const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

function render() {
	const win = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	}).window;
	installPopover(win, { invokers: true });
	win.eval(bundle);
	const { mount, flushSync, Timestamp } = win.__fixture;
	mount(Timestamp, { target: win.document.body, props: { value: '2026-06-14T07:30:00Z', mode: 'iso' } });
	flushSync();
	const trigger = /** @type {HTMLElement} */ (win.document.querySelector('[popovertarget]'));
	const panel = /** @type {HTMLElement} */ (
		win.document.getElementById(trigger.getAttribute('popovertarget') ?? '')
	);
	const pointer = (/** @type {string} */ type, /** @type {string} */ pointerType) => {
		trigger.dispatchEvent(Object.assign(new win.Event(type), { pointerType }));
		flushSync();
	};
	const isOpen = () => panel.hasAttribute(POPOVER_OPEN);
	return { trigger, panel, pointer, isOpen };
}

test('hovering a Timestamp with a fine pointer opens the details', async () => {
	const { panel, pointer, isOpen } = render();
	assert.equal(isOpen(), false);
	pointer('pointerenter', 'mouse');
	await wait(250);
	assert.ok(isOpen());
	assert.match(panel.textContent ?? '', /2026-06-14T07:30:00\.000Z/);
});

test('a touch pointerenter does not open the details', async () => {
	const { pointer, isOpen } = render();
	pointer('pointerenter', 'touch');
	await wait(250);
	assert.equal(isOpen(), false);
});

test('clicking a Timestamp still opens the details', () => {
	const { trigger, isOpen } = render();
	trigger.click();
	assert.ok(isOpen());
});
