import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-data-table-row.js');

/** @param {Record<string, unknown>} props */
function render(props) {
	const win = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' }).window;
	win.ResizeObserver = class {
		observe() {}
		disconnect() {}
	};
	win.eval(bundle);
	const { mount, flushSync, Fixture } = win.__fixture;
	mount(Fixture, { target: win.document.body, props: { log: [], clickable: false, ...props } });
	flushSync();
	const doc = win.document;
	const names = () =>
		[...doc.querySelectorAll('tr[data-part="row"]')].map((tr) => tr.querySelectorAll('td')[1].textContent?.trim());
	/** @param {string} label */
	const sort = (label) => {
		const btn = [...doc.querySelectorAll('.dt-sort')].find((b) => b.textContent?.includes(label));
		/** @type {HTMLElement} */ (btn).click();
		flushSync();
	};
	return { names, sort };
}

/** @param {string} key @param {Record<string, unknown>} [extra] */
const columns = (key, extra = {}) => [
	{ key: 'pick', label: 'Pick' },
	{ key: 'name', label: 'Name' },
	{ key, label: 'By', sortable: true, ...extra }
];

test('Date values sort by time, not by their string form', () => {
	const rows = [
		{ id: 1, name: 'mar', at: new Date('2024-03-01T00:00:00Z') },
		{ id: 2, name: 'jan', at: new Date('2024-01-01T00:00:00Z') },
		{ id: 3, name: 'feb', at: new Date('2024-02-02T00:00:00Z') }
	];
	const { names, sort } = render({ columns: columns('at'), rows });
	sort('By');
	assert.deepEqual(names(), ['jan', 'feb', 'mar']);
	sort('By');
	assert.deepEqual(names(), ['mar', 'feb', 'jan']);
});

test('numeric strings sort numerically ("9" before "10")', () => {
	const rows = [
		{ id: 1, name: 'ten', size: '10' },
		{ id: 2, name: 'nine', size: '9' },
		{ id: 3, name: 'hundred', size: '100' },
		{ id: 4, name: 'two', size: '2' }
	];
	const { names, sort } = render({ columns: columns('size'), rows });
	sort('By');
	assert.deepEqual(names(), ['two', 'nine', 'ten', 'hundred']);
});

test('strings compare case-insensitively with numeric segments', () => {
	const rows = [
		{ id: 1, name: 'b', label: 'item-10' },
		{ id: 2, name: 'a', label: 'Item-9' },
		{ id: 3, name: 'c', label: 'apple' }
	];
	const { names, sort } = render({ columns: columns('label'), rows });
	sort('By');
	assert.deepEqual(names(), ['c', 'a', 'b']);
});

test('booleans and bigints compare by value; nulls stay last', () => {
	const bools = [
		{ id: 1, name: 'yes', on: true },
		{ id: 2, name: 'none', on: null },
		{ id: 3, name: 'no', on: false }
	];
	const b = render({ columns: columns('on'), rows: bools });
	b.sort('By');
	assert.deepEqual(b.names(), ['no', 'yes', 'none']);
	b.sort('By');
	assert.deepEqual(b.names(), ['yes', 'no', 'none']);

	const bigs = [
		{ id: 1, name: 'big', n: 10n ** 20n },
		{ id: 2, name: 'small', n: 9n },
		{ id: 3, name: 'mid', n: 10n }
	];
	const n = render({ columns: columns('n'), rows: bigs });
	n.sort('By');
	assert.deepEqual(n.names(), ['small', 'mid', 'big']);
});

test('Column.sortValue overrides the displayed value as the sort key', () => {
	const rows = [
		{ id: 1, name: 'x', when: 'yesterday', ts: 2 },
		{ id: 2, name: 'y', when: 'last week', ts: 1 },
		{ id: 3, name: 'z', when: 'today', ts: 3 }
	];
	const { names, sort } = render({
		columns: columns('when', { sortValue: (/** @type {{ ts: number }} */ r) => r.ts }),
		rows
	});
	sort('By');
	assert.deepEqual(names(), ['y', 'x', 'z']);
});
