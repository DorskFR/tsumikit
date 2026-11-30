import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-toaster-focus.svelte.js');

function render() {
	const dom = new JSDOM('<!doctype html><html><body><button id="outside">outside</button></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	});
	const w = dom.window;
	w.HTMLElement.prototype.showPopover = () => {};
	w.HTMLElement.prototype.hidePopover = () => {};
	w.eval(bundle);
	const { mount, flushSync, Toaster, toasts } = w.__fixture;
	mount(Toaster, { target: w.document.body });
	flushSync();
	const cleanup = () => {
		for (const t of [...toasts.items]) toasts.remove(t.id);
		flushSync();
	};
	return { w, doc: w.document, toasts, flush: flushSync, cleanup };
}

test('an action toast has a focusable, named close button that dismisses without running the action', async () => {
	const r = render();
	let runs = 0;
	const id = r.toasts.error('Import failed', 0, { label: 'Open', run: () => void runs++ });
	r.flush();
	const card = /** @type {HTMLElement} */ (r.doc.querySelector('.toast'));
	const buttons = /** @type {HTMLButtonElement[]} */ ([...card.querySelectorAll('button')]);
	assert.deepEqual(
		buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim()),
		['Open', 'Dismiss'],
		'the close button sits right after the action'
	);
	const close = buttons[1];
	assert.equal(close.type, 'button');
	assert.ok(!close.disabled);
	assert.ok(close.tabIndex >= 0);
	close.focus();
	assert.equal(r.doc.activeElement, close);
	close.click();
	r.flush();
	await new Promise((res) => setTimeout(res, 0));
	assert.equal(runs, 0, 'the action did not run');
	assert.equal(r.toasts.items.find((/** @type {{ id: number }} */ t) => t.id === id)?.leaving, true);
	r.cleanup();
});

test('the message of an action toast is plain text, not a second dismiss target', () => {
	const r = render();
	r.toasts.show('Message deleted', { duration: 0, action: { label: 'Undo', run() {} } });
	r.flush();
	const text = r.doc.querySelector('.toast .toast-text');
	assert.equal(text?.tagName, 'SPAN');
	assert.equal(r.doc.querySelectorAll('.toast [aria-label^="Dismiss"]').length, 1);
	r.cleanup();
});

test('a toast without an action is still one dismiss button showing the ×', () => {
	const r = render();
	r.toasts.ok('Saved', 0);
	r.flush();
	const card = /** @type {HTMLElement} */ (r.doc.querySelector('.toast'));
	assert.equal(card.tagName, 'BUTTON');
	assert.equal(card.getAttribute('aria-label'), 'Dismiss: Saved');
	assert.equal(card.querySelectorAll('.toast-icon svg').length, 2);
	card.click();
	r.flush();
	assert.equal(r.toasts.items[0].leaving, true);
	r.cleanup();
});
