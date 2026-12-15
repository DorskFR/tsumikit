import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';
import { readDocs } from './helpers.mjs';

/** @param {string} p */
const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const [source, docs, demo] = await Promise.all([
	read('../src/lib/components/molecules/SortableList.svelte'),
	readDocs('components.md'),
	read('../src/demo/molecules/SortableList/05-Cover.svelte')
]);
const style = source.slice(source.indexOf('<style>'));
const bundle = await buildFixture('mount-sortable-list-cover.js');

const TRACKS = [
	{ id: 'a', title: 'Night drive' },
	{ id: 'b', title: 'Paper moon' },
	{ id: 'c', title: 'Low tide' }
];
const ROW_H = 48;
const LIST_TOP = 100;

/** @param {Record<string, unknown>} props */
function render(props = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	const win = dom.window;
	win.HTMLElement.prototype.getBoundingClientRect = function () {
		let top = 0;
		let height = 0;
		if (this.matches('li.sl-row')) {
			top = LIST_TOP + Array.from(this.parentElement?.children ?? []).indexOf(this) * ROW_H;
			height = ROW_H;
		} else if (this.matches('.sl-list')) {
			top = LIST_TOP;
			height = ROW_H * (this.children.length || 1);
		}
		return /** @type {DOMRect} */ ({ top, bottom: top + height, height, left: 0, right: 300, width: 300, x: 0, y: top, toJSON() {} });
	};
	win.eval(bundle);
	const { mount, flushSync, Fixture } = win.__fixture;
	mount(Fixture, { target: win.document.body, props: { initial: TRACKS, ...props } });
	flushSync();
	const doc = win.document;
	/** @param {string} k */
	const rowOf = (k) => /** @type {HTMLElement} */ (doc.querySelector(`li[data-key="${k}"]`));
	/** @param {string} k */
	const cover = (k) => /** @type {HTMLButtonElement} */ (rowOf(k).querySelector('.sl-cover > button'));
	return {
		doc,
		rowOf,
		cover,
		order: () => Array.from(doc.querySelectorAll('li.sl-row')).map((li) => /** @type {HTMLElement} */ (li).dataset.key),
		live: () => doc.querySelector('[role="status"]')?.textContent ?? '',
		/** @param {HTMLElement} el @param {string} key @param {Record<string, unknown>} [init] */
		key: (el, key, init = {}) => {
			el.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
			flushSync();
		},
		/** @param {string} type @param {number} y @param {EventTarget} target */
		pointer: (type, y, target = doc.body) => {
			const e = new (win.PointerEvent ?? win.MouseEvent)(type, { bubbles: true, cancelable: true, clientX: 10, clientY: y, button: 0 });
			Object.defineProperty(e, 'pointerId', { value: 1 });
			Object.defineProperty(e, 'pointerType', { value: 'mouse' });
			target.dispatchEvent(e);
			flushSync();
		}
	};
}

test('cover rows have one control: the cover, named for the row; the title is plain text', () => {
	const ui = render();
	for (const t of TRACKS) {
		const row = ui.rowOf(t.id);
		const controls = row.querySelectorAll('button, a[href], input, [role=button], [tabindex]');
		assert.equal(controls.length, 1, `${t.id}: ${[...controls].map((c) => c.outerHTML).join(' ')}`);
		const btn = ui.cover(t.id);
		assert.ok(btn, 'the control sits on the cover');
		assert.equal(btn.dataset.part, 'grip');
		assert.equal(btn.getAttribute('aria-label'), `Reorder ${t.title}`);
		assert.equal(btn.getAttribute('aria-pressed'), 'false');
		assert.match(ui.doc.getElementById(btn.getAttribute('aria-describedby') ?? '')?.textContent ?? '', /Space or Enter/);
		assert.ok(row.querySelector('.sl-cover [data-tsu="Artwork"]'));
		assert.equal(row.querySelector('.title')?.closest('button'), null);
		assert.equal(row.querySelector('.sl-grip-spacer'), null);
	}
});

test('a cover row still takes the arrows when asked', () => {
	const ui = render({ arrows: true });
	assert.equal(ui.rowOf('a').querySelectorAll('[data-part="up"], [data-part="down"]').length, 2);
});

test('a locked cover row keeps its artwork and has no control', () => {
	const ui = render({ initial: [{ ...TRACKS[0], done: true }, ...TRACKS.slice(1)] });
	assert.ok(ui.rowOf('a').querySelector('.sl-cover [data-tsu="Artwork"]'));
	assert.equal(ui.rowOf('a').querySelector('button'), null);
});

test('keyboard reorder runs on the cover: Space grabs, arrows move, Enter drops; Alt+arrow steps', async () => {
	/** @type {unknown[][]} */
	const calls = [];
	const ui = render({ onreorder: (/** @type {string[]} */ k, /** @type {unknown} */ m) => calls.push(JSON.parse(JSON.stringify([k, m]))) });
	ui.cover('a').focus();
	ui.key(ui.cover('a'), ' ');
	assert.equal(ui.cover('a').getAttribute('aria-pressed'), 'true');
	assert.equal(ui.live(), 'Grabbed Night drive, position 1 of 3.');
	ui.key(ui.cover('a'), 'ArrowDown');
	ui.key(ui.cover('a'), 'Enter');
	assert.deepEqual(calls, [[['b', 'a', 'c'], { key: 'a', from: 0, to: 1 }]]);
	await new Promise((r) => setTimeout(r, 0));
	assert.equal(ui.doc.activeElement, ui.cover('a'), 'focus stays on the moved cover');
	ui.key(ui.cover('a'), 'ArrowDown', { altKey: true });
	assert.deepEqual(ui.order(), ['b', 'c', 'a']);
	assert.equal(calls.length, 2);
});

test('pointer: dragging the cover reorders', () => {
	/** @type {string[][]} */
	const calls = [];
	const ui = render({ onreorder: (/** @type {string[]} */ k) => calls.push([...k]) });
	const start = LIST_TOP + 20;
	ui.pointer('pointerdown', start, ui.cover('a'));
	ui.pointer('pointermove', start + 10);
	assert.ok(ui.rowOf('a').classList.contains('lifted'));
	ui.pointer('pointermove', start + 60);
	ui.pointer('pointerup', start + 60);
	assert.deepEqual(calls, [['b', 'a', 'c']]);
});

test('styles: the cover control fills the artwork and is a touch target on coarse pointers', () => {
	assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
	assert.match(style, /\.sl-cover > \.sl-grip\s*{[^}]*position: absolute;[^}]*inset: 0;/);
	const coarse = style.slice(style.indexOf('@media (pointer: coarse)'));
	assert.match(coarse, /\.sl-cover,\s*\.sortable-sm \.sl-cover\s*{\s*width: var\(--touch-target\);/);
	assert.match(coarse, /\.sl-lift,\s*\.sortable-sm \.sl-lift\s*{\s*min-height: var\(--touch-target\);/);
});

test('documented and demoed', () => {
	assert.match(docs, /`cover` snippet/);
	assert.match(demo, /{#snippet cover\(/);
	assert.doesNotMatch(demo, /onselect|bind:selected|arrows=/);
});
