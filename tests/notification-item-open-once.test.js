import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('NotificationItemOpenMount.js');
const settle = () => new Promise((r) => setTimeout(r, 0));
/** @type {import('jsdom').DOMWindow[]} */
const windows = [];
after(() => {
	for (const w of windows) w.close();
});

/** @param {{ href?: string }} props */
function render(props = {}) {
	const w = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true,
		url: 'http://localhost/'
	}).window;
	windows.push(w);
	w.matchMedia = /** @type {any} */ (
		() => ({ matches: false, addEventListener() {}, removeEventListener() {} })
	);
	w.eval(bundle);
	const { mount, flushSync, Fixture } = w.__fixture;
	/** @type {string[]} */
	const log = [];
	mount(Fixture, { target: w.document.body, props: { ...props, log } });
	flushSync();
	const doc = w.document;
	const root = /** @type {HTMLElement} */ (doc.querySelector('[data-tsu="NotificationItem"]'));
	const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (root.querySelector(s));
	return { w, doc, root, log, q, flushSync };
}

for (const href of ['#deploy', undefined]) {
	const kind = href ? 'href row' : 'plain row';
	test(`${kind}: clicking the row body fires onopen exactly once`, async () => {
		const ui = render({ href });
		ui.q('.notif-text').click();
		ui.flushSync();
		await settle();
		assert.deepEqual(ui.log, ['open']);
	});

	test(`${kind}: Enter on the focused row fires onopen exactly once`, async () => {
		const ui = render({ href });
		ui.root.focus();
		ui.root.dispatchEvent(new ui.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		ui.flushSync();
		await settle();
		assert.deepEqual(ui.log, ['open']);
	});
}

test('href row: clicking the title link fires onopen exactly once', async () => {
	const ui = render({ href: '#deploy' });
	ui.q('a.notif-title').click();
	ui.flushSync();
	await settle();
	assert.deepEqual(ui.log, ['open']);
});

test('confirm step: focus moves to the confirm button, cancel returns it to the action', async () => {
	const ui = render();
	const del = ui.q('[data-action="delete"]');
	del.focus();
	del.click();
	ui.flushSync();
	await settle();
	const confirm = ui.q('[data-confirm]');
	assert.ok(confirm, 'confirm button renders');
	assert.equal(ui.doc.activeElement, confirm);
	const cancel = /** @type {HTMLElement} */ (confirm.nextElementSibling);
	cancel.click();
	ui.flushSync();
	await settle();
	assert.equal(ui.q('[data-confirm]'), null);
	assert.equal(ui.doc.activeElement, ui.q('[data-action="delete"]'));
	assert.deepEqual(ui.log, []);
});

test('confirm step: confirming fires the action and returns focus to it', async () => {
	const ui = render();
	ui.q('[data-action="delete"]').click();
	ui.flushSync();
	await settle();
	ui.q('[data-confirm]').click();
	ui.flushSync();
	await settle();
	assert.deepEqual(ui.log, ['action:delete']);
	assert.equal(ui.doc.activeElement, ui.q('[data-action="delete"]'));
});
