import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';
import { normalize, rule } from './helpers.mjs';

const bundle = await buildFixture('mount-data-table-overflow.js');
const source = await readFile(new URL('../src/lib/components/organisms/DataTable.svelte', import.meta.url), 'utf8');
const css = source.slice(source.indexOf('<style>'));

/** @param {Record<string, unknown>} [props] */
function setup(props = {}) {
	const win = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' }).window;
	/** @type {{ cb: ResizeObserverCallback, els: Element[] }[]} */
	const observers = [];
	win.ResizeObserver = class {
		/** @param {ResizeObserverCallback} cb */
		constructor(cb) {
			this.o = { cb, els: /** @type {Element[]} */ ([]) };
			observers.push(this.o);
		}
		/** @param {Element} el */
		observe(el) {
			this.o.els.push(el);
		}
		disconnect() {
			this.o.els = [];
		}
	};
	win.eval(bundle);
	const { mount, flushSync, Fixture } = win.__fixture;
	mount(Fixture, { target: win.document.body, props });
	flushSync();
	const root = /** @type {HTMLElement} */ (win.document.querySelector('[data-tsu="DataTable"]'));
	const box = { scrollWidth: 900, clientWidth: 390, clientHeight: 240, scrollLeft: 0 };
	for (const key of /** @type {const} */ (['scrollWidth', 'clientWidth', 'clientHeight'])) {
		Object.defineProperty(root, key, { configurable: true, get: () => box[key] });
	}
	Object.defineProperty(root, 'scrollLeft', { configurable: true, get: () => box.scrollLeft });
	const observe = (/** @type {number} */ width) => {
		for (const o of observers) {
			if (o.els.includes(root)) o.cb([/** @type {any} */ ({ target: root, contentRect: { width } })], /** @type {any} */ (null));
		}
		flushSync();
	};
	const scrollTo = (/** @type {number} */ x) => {
		box.scrollLeft = x;
		root.dispatchEvent(new win.Event('scroll'));
		flushSync();
	};
	return { root, box, observe, scrollTo, flushSync };
}

test('a scroller with hidden columns on the end side marks data-overflow="end"', () => {
	const t = setup();
	assert.equal(t.root.getAttribute('data-overflow'), null, 'nothing before the first measure');
	t.observe(390);
	assert.equal(t.root.getAttribute('data-overflow'), 'end');
	const edges = /** @type {HTMLElement} */ (t.root.querySelector('.dt-edges'));
	assert.equal(edges.getAttribute('aria-hidden'), 'true');
	assert.equal(edges.style.height, '240px');
	assert.equal(edges.style.marginBlockEnd, '-240px');
});

test('scrolling moves the marker: middle is both sides, the far end is start only', () => {
	const t = setup();
	t.observe(390);
	t.scrollTo(200);
	assert.equal(t.root.getAttribute('data-overflow'), 'both');
	t.scrollTo(510);
	assert.equal(t.root.getAttribute('data-overflow'), 'start');
	t.scrollTo(0);
	assert.equal(t.root.getAttribute('data-overflow'), 'end');
});

test('RTL scrollLeft (negative) reads the same way', () => {
	const t = setup();
	t.observe(390);
	t.scrollTo(-510);
	assert.equal(t.root.getAttribute('data-overflow'), 'start');
});

test('a table that fits shows no edge shadow', () => {
	const t = setup();
	t.observe(390);
	t.box.scrollWidth = 390;
	t.observe(390);
	assert.equal(t.root.getAttribute('data-overflow'), null);
});

test('stacked cards never overflow: no marker and no edge layer', () => {
	const t = setup({ responsive: 'stack' });
	t.observe(320);
	assert.ok(t.root.hasAttribute('data-stacked'));
	assert.equal(t.root.getAttribute('data-overflow'), null);
	assert.equal(t.root.querySelector('.dt-edges'), null);
});

test('edge shadows are hidden until a side overflows, pinned to the scrollport and inert', () => {
	assert.equal(rule(css, '.dt-edges').position, 'sticky');
	assert.equal(rule(css, '.dt-edges').height, '0');
	assert.equal(rule(css, '.dt-edges')['pointer-events'], 'none');
	assert.equal(rule(normalize(css), '.dt-edges::before, .dt-edges::after').opacity, '0');
	assert.match(rule(normalize(css), '.dt-edges::before, .dt-edges::after').transition, /^opacity /);
	assert.match(normalize(css), /\[data-overflow='start'\] > \.dt-edges::before, \[data-overflow='end'\] > \.dt-edges::after, \[data-overflow='both'\] > \.dt-edges::before, \[data-overflow='both'\] > \.dt-edges::after \{ opacity: 1; \}/);
	assert.match(rule(css, '.dt-edges::before').background, /var\(--scrim\)/);
});
