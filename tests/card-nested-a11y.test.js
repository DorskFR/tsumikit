import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('CardNestedMount.js');
const INTERACTIVE = 'button,a[href],input,select,textarea,[role=button],[tabindex]:not([tabindex="-1"])';

function render(props = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	});
	dom.window.eval(bundle);
	const { mount, flushSync, Fixture } = dom.window.__fixture;
	/** @type {string[]} */
	const log = [];
	const app = mount(Fixture, { target: dom.window.document.body, props: { log, ...props } });
	flushSync();
	const doc = dom.window.document;
	const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (doc.getElementById(id));
	/** @param {string} id @param {string} key */
	const key = (id, key) => {
		const e = new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
		$(id).dispatchEvent(e);
		return e;
	};
	const settle = async () => {
		await new Promise((r) => dom.window.setTimeout(r, 0));
		flushSync();
	};
	return { dom, doc, log, app, $, key, settle, flushSync };
}

/** @param {Document} doc */
function nestedInteractive(doc) {
	return [...doc.querySelectorAll(INTERACTIVE)].filter((el) => el.parentElement?.closest(INTERACTIVE));
}

test('an interactive card with nested controls is not a role=button wrapping them', async () => {
	const ui = render();
	await ui.settle();
	const card = ui.$('nested');
	assert.equal(card.getAttribute('role'), null);
	assert.equal(card.getAttribute('tabindex'), null);
	assert.deepEqual(nestedInteractive(ui.doc).map((el) => el.id), []);
	ui.$('nested-body').click();
	ui.$('nested-btn').click();
	assert.deepEqual(ui.log, ['nested', 'nested-btn']);
});

test('an interactive card without nested controls keeps role=button and tabindex=0', async () => {
	const ui = render();
	await ui.settle();
	assert.equal(ui.$('plain').getAttribute('role'), 'button');
	assert.equal(ui.$('plain').getAttribute('tabindex'), '0');
	ui.key('plain', 'Enter');
	const space = ui.key('plain', ' ');
	assert.ok(space.defaultPrevented);
	assert.deepEqual(ui.log, ['plain', 'plain']);
});

test('nested controls added later drop role=button', async () => {
	const ui = render({ extra: false });
	await ui.settle();
	assert.equal(ui.$('plain').getAttribute('role'), 'button');
	const ui2 = render({ extra: true });
	await ui2.settle();
	assert.equal(ui2.$('plain').getAttribute('role'), null);
	assert.deepEqual(nestedInteractive(ui2.doc).map((el) => el.id), []);
	const link = ui2.$('late-link');
	link.remove();
	await ui2.settle();
	assert.equal(ui2.$('plain').getAttribute('role'), 'button');
});

test('a consumer onkeydown runs first and Enter/Space still activate the card', async () => {
	const ui = render();
	await ui.settle();
	ui.key('tracked', 'Enter');
	ui.key('tracked', ' ');
	ui.key('tracked', 'a');
	assert.deepEqual(ui.log, ['key:Enter', 'tracked', 'key: ', 'tracked', 'key:a']);
});

test('a consumer onkeydown that prevents default skips activation', async () => {
	const ui = render();
	await ui.settle();
	ui.key('blocked', 'Enter');
	ui.key('blocked', ' ');
	assert.deepEqual(ui.log, ['blocked-key:Enter', 'blocked-key: ']);
});

test('native cards forward the consumer onkeydown', async () => {
	const ui = render();
	await ui.settle();
	ui.key('native', 'Enter');
	assert.deepEqual(ui.log, ['native-key:Enter']);
});
