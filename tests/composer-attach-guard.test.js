import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('ComposerGuardMount.svelte.js');

/** @param {Record<string, unknown>} init */
function render(init = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	const { window } = dom;
	window.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
	window.URL.createObjectURL = () => 'blob:x';
	window.URL.revokeObjectURL = () => {};
	window.eval(bundle);
	const { mount, flushSync, Fixture, props } = window.__fixture;
	/** @type {File[][]} */
	const added = [];
	/** @type {File[][]} */
	const sent = [];
	const live = props({ ...init, onfiles: (/** @type {File[]} */ f) => added.push([...f]), onsubmit: (/** @type {string} */ _v, /** @type {File[]} */ f) => sent.push([...f]) });
	mount(Fixture, { target: window.document.body, props: live });
	flushSync();
	const root = /** @type {HTMLElement} */ (window.document.querySelector('[data-tsu="Composer"]'));
	const field = /** @type {HTMLTextAreaElement} */ (root.querySelector('textarea'));
	const file = (/** @type {string} */ name, /** @type {string} */ type) => new window.File(['x'], name, { type });
	/** @param {File[]} files */
	const paste = (files) => {
		const e = new window.Event('paste', { bubbles: true, cancelable: true });
		Object.defineProperty(e, 'clipboardData', { value: { files, types: files.length ? ['Files'] : ['text/plain'] } });
		field.dispatchEvent(e);
		flushSync();
		return e;
	};
	/** @param {string} type @param {File[]} files @param {string[]} [types] */
	const drag = (type, files, types = ['Files']) => {
		const e = new window.Event(type, { bubbles: true, cancelable: true });
		const dataTransfer = { types, files, dropEffect: 'unset' };
		Object.defineProperty(e, 'dataTransfer', { value: dataTransfer });
		field.dispatchEvent(e);
		flushSync();
		return Object.assign(e, { dropEffect: dataTransfer.dropEffect });
	};
	const send = () => {
		live.value = 'hi';
		flushSync();
		field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		flushSync();
	};
	return { live, root, field, file, paste, drag, send, added, sent, flushSync };
}

test('an attach-enabled Composer still takes pasted and dropped files', () => {
	const ui = render();
	const pasted = ui.paste([ui.file('a.png', 'image/png')]);
	assert.equal(pasted.defaultPrevented, true);
	ui.drag('dragenter', []);
	assert.ok(ui.root.classList.contains('dragging'));
	const over = ui.drag('dragover', []);
	assert.equal(over.defaultPrevented, true);
	assert.equal(over.dropEffect, 'copy');
	assert.equal(ui.drag('drop', [ui.file('b.pdf', 'application/pdf')]).defaultPrevented, true);
	assert.ok(!ui.root.classList.contains('dragging'));
	assert.deepEqual(ui.added.map((f) => f.map((x) => x.name)), [['a.png'], ['b.pdf']]);
	ui.send();
	assert.deepEqual(ui.sent.map((f) => f.map((x) => x.name)), [['a.png', 'b.pdf']]);
});

for (const [name, init] of /** @type {const} */ ([
	['without an attach control', { attach: false }],
	['while disabled', { disabled: true }],
	['while busy', { busy: true }]
])) {
	test(`Composer ignores pasted and dropped files ${name}, cancels file drops and leaves text native`, () => {
		const ui = render(init);
		const pasted = ui.paste([ui.file('a.png', 'image/png')]);
		assert.equal(pasted.defaultPrevented, false, 'paste stays native');
		assert.equal(ui.paste([]).defaultPrevented, false, 'text paste stays native');
		assert.equal(ui.drag('dragenter', []).defaultPrevented, false);
		assert.ok(!ui.root.classList.contains('dragging'), 'no drag outline');
		const over = ui.drag('dragover', []);
		assert.equal(over.defaultPrevented, true, 'file dragover is cancelled so the browser cannot open the file');
		assert.equal(over.dropEffect, 'none', 'and shows a no-drop cursor');
		assert.equal(ui.drag('drop', [ui.file('b.png', 'image/png')]).defaultPrevented, true, 'file drop is cancelled and discarded');
		assert.equal(ui.drag('dragover', [], ['text/plain']).defaultPrevented, false, 'text dragover stays native');
		assert.equal(ui.drag('drop', [], ['text/plain']).defaultPrevented, false, 'text drop stays native');
		assert.deepEqual(ui.added, []);
		ui.live.busy = false;
		ui.live.disabled = false;
		ui.flushSync();
		ui.send();
		assert.deepEqual(ui.sent, [[]], 'nothing reaches onsubmit');
	});
}

test('Composer filters pasted and dropped files by accept', () => {
	const ui = render({ accept: 'image/*, .md' });
	ui.paste([ui.file('a.png', 'image/png'), ui.file('doc.pdf', 'application/pdf')]);
	ui.drag('drop', [ui.file('notes.MD', ''), ui.file('x.zip', 'application/zip')]);
	ui.drag('drop', [ui.file('only.pdf', 'application/pdf')]);
	assert.deepEqual(ui.added.map((f) => f.map((x) => x.name)), [['a.png'], ['notes.MD']]);
	ui.send();
	assert.deepEqual(ui.sent.map((f) => f.map((x) => x.name)), [['a.png', 'notes.MD']]);
});

test('accept alone turns attaching on, exact MIME types match exactly', () => {
	const ui = render({ attach: false, accept: 'application/pdf' });
	ui.paste([ui.file('a.pdf', 'application/pdf'), ui.file('b.png', 'image/png')]);
	assert.deepEqual(ui.added, []);
	ui.send();
	assert.deepEqual(ui.sent.map((f) => f.map((x) => x.name)), [['a.pdf']]);
});

test('turning busy on mid-drag drops the outline', () => {
	const ui = render();
	ui.drag('dragenter', []);
	assert.ok(ui.root.classList.contains('dragging'));
	ui.live.busy = true;
	ui.flushSync();
	assert.ok(!ui.root.classList.contains('dragging'));
});
