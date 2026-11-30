import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-data-table-row.js');

const rows = [
	{ id: 1, name: 'c' },
	{ id: 2, name: 'a' },
	{ id: 3, name: 'b' }
];

function render() {
	const win = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' }).window;
	win.ResizeObserver = class {
		observe() {}
		disconnect() {}
	};
	win.eval(bundle);
	const { mount, flushSync, Fixture } = win.__fixture;
	/** @type {string[]} */
	const log = [];
	mount(Fixture, { target: win.document.body, props: { log, rows } });
	flushSync();
	const doc = win.document;
	const rowEls = () => /** @type {HTMLElement[]} */ ([...doc.querySelectorAll('tr[data-part="row"]')]);
	const byName = (/** @type {string} */ name) =>
		/** @type {HTMLElement} */ (rowEls().find((tr) => tr.querySelectorAll('td')[1].textContent?.trim() === name));
	const tabbable = () =>
		rowEls()
			.filter((tr) => tr.getAttribute('tabindex') === '0')
			.map((tr) => tr.querySelectorAll('td')[1].textContent?.trim());
	const focused = () => {
		const el = doc.activeElement;
		return el && el.matches('tr[data-part="row"]') ? el.querySelectorAll('td')[1].textContent?.trim() : null;
	};
	/** @param {string} key @param {Element} [el] */
	const press = (key, el = /** @type {Element} */ (doc.activeElement)) => {
		const ev = new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
		el.dispatchEvent(ev);
		flushSync();
		return ev;
	};
	const sort = () => {
		/** @type {HTMLElement} */ (doc.querySelector('.dt-sort')).click();
		flushSync();
	};
	return { doc, log, rowEls, byName, tabbable, focused, press, sort, flushSync };
}

test('a clickable table is a plain table, not role=grid', () => {
	const { doc } = render();
	assert.equal(doc.querySelector('table')?.hasAttribute('role'), false);
	assert.equal(doc.querySelector('[role="grid"]'), null);
});

test('only one row is a Tab stop, the first by default', () => {
	const { rowEls, tabbable } = render();
	assert.deepEqual(tabbable(), ['c']);
	assert.deepEqual(
		rowEls().map((tr) => tr.getAttribute('tabindex')),
		['0', '-1', '-1']
	);
});

test('ArrowDown/ArrowUp move focus between rows and carry the Tab stop', () => {
	const { rowEls, tabbable, focused, press, flushSync } = render();
	rowEls()[0].focus();
	flushSync();
	assert.equal(press('ArrowDown').defaultPrevented, true);
	assert.equal(focused(), 'a');
	assert.deepEqual(tabbable(), ['a']);
	press('ArrowDown');
	press('ArrowDown');
	assert.equal(focused(), 'b');
	press('ArrowUp');
	assert.equal(focused(), 'a');
	press('ArrowUp');
	press('ArrowUp');
	assert.equal(focused(), 'c');
	assert.deepEqual(tabbable(), ['c']);
});

test('Home/End jump to the first and last row', () => {
	const { rowEls, tabbable, focused, press, flushSync } = render();
	rowEls()[0].focus();
	flushSync();
	press('End');
	assert.equal(focused(), 'b');
	assert.deepEqual(tabbable(), ['b']);
	press('Home');
	assert.equal(focused(), 'c');
});

test('Enter activates the focused row after arrow movement', () => {
	const { log, rowEls, press, flushSync } = render();
	rowEls()[0].focus();
	flushSync();
	press('ArrowDown');
	assert.equal(press('Enter').defaultPrevented, true);
	press(' ');
	assert.deepEqual(log, ['row:a', 'row:a']);
});

test('arrow keys from a control inside a row are left alone', () => {
	const { doc, rowEls, focused, press, flushSync } = render();
	rowEls()[0].focus();
	flushSync();
	const input = /** @type {HTMLElement} */ (rowEls()[0].querySelector('[data-testid="pick"]'));
	assert.equal(press('ArrowDown', input).defaultPrevented, false);
	assert.equal(press('End', input).defaultPrevented, false);
	assert.equal(focused(), 'c');
	assert.equal(doc.activeElement, rowEls()[0]);
});

test('focus and the Tab stop survive re-sorting', () => {
	const { byName, tabbable, focused, press, sort, rowEls, flushSync } = render();
	byName('b').focus();
	flushSync();
	assert.deepEqual(tabbable(), ['b']);
	sort();
	assert.deepEqual(
		rowEls().map((tr) => tr.querySelectorAll('td')[1].textContent?.trim()),
		['a', 'b', 'c']
	);
	assert.equal(focused(), 'b');
	assert.deepEqual(tabbable(), ['b']);
	press('ArrowDown');
	assert.equal(focused(), 'c');
});
