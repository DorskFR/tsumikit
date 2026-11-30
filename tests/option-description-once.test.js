import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-option-description.js');
const noteHintBundle = await buildFixture('RadioGroupNoteHintMount.js');

/** @param {{ variant?: 'list' | 'rows' | 'swatch' }} props */
function render(props = {}, script = bundle) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	});
	dom.window.eval(script);
	const { mount, flushSync, Fixture } = dom.window.__fixture;
	mount(Fixture, { target: dom.window.document.body, props: { ...props, calls: [], buttonCalls: [] } });
	flushSync();
	const doc = dom.window.document;
	return {
		doc,
		radios: () => /** @type {HTMLInputElement[]} */ ([...doc.querySelectorAll('input[type="radio"]')]),
		buttons: () => /** @type {HTMLButtonElement[]} */ ([...doc.querySelectorAll('[data-tsu="OptionButton"]')])
	};
}

/** @param {Document} doc @param {Element} el @param {string} attr */
function refText(doc, el, attr) {
	const ids = el.getAttribute(attr);
	assert.ok(ids, `${attr} is set`);
	return ids
		.split(' ')
		.map((id) => doc.getElementById(id)?.textContent?.trim() ?? '')
		.join(' ');
}

for (const variant of /** @type {const} */ (['list', 'rows'])) {
	test(`RadioGroup ${variant}: the name is the label text only, the description is described once`, () => {
		const ui = render({ variant });
		const [fast, careful, plain] = ui.radios();
		assert.equal(refText(ui.doc, fast, 'aria-labelledby'), 'Fast');
		assert.equal(refText(ui.doc, fast, 'aria-describedby'), 'Skips the review pass.');
		assert.equal(refText(ui.doc, careful, 'aria-labelledby'), 'Careful');
		const target = ui.doc.getElementById(/** @type {string} */ (fast.getAttribute('aria-labelledby')));
		assert.ok(target?.classList.contains('label-text'));
		assert.equal(plain.getAttribute('aria-labelledby'), null);
	});
}

test('RadioGroup swatch: aria-label names the input, the description stays described', () => {
	const ui = render({ variant: 'swatch' });
	const [fast] = ui.radios();
	assert.equal(fast.getAttribute('aria-label'), 'Fast');
	assert.equal(fast.getAttribute('aria-labelledby'), null);
	assert.equal(refText(ui.doc, fast, 'aria-describedby'), 'Skips the review pass.');
});

test('OptionButton: the description is not part of the accessible name', () => {
	const ui = render();
	const [a, b, c] = ui.buttons();
	assert.equal(refText(ui.doc, a, 'aria-labelledby'), 'A');
	assert.equal(refText(ui.doc, a, 'aria-describedby'), 'First card.');
	assert.equal(b.getAttribute('aria-labelledby'), null);
	assert.equal(c.getAttribute('aria-labelledby'), null);
});

test('RadioGroup rows: note and hint stay announced via aria-describedby after the description', () => {
	const ui = render({ variant: 'rows' }, noteHintBundle);
	const [fast, lean] = ui.radios();
	assert.equal(refText(ui.doc, fast, 'aria-labelledby'), 'Fast');
	assert.equal(refText(ui.doc, fast, 'aria-describedby'), 'Uses more memory. Beta About 2x RAM.');
	assert.equal(lean.getAttribute('aria-labelledby'), null);
	assert.equal(lean.getAttribute('aria-describedby'), null);
});

test('RadioGroup list: hint stays announced via aria-describedby after the description', () => {
	const ui = render({ variant: 'list' }, noteHintBundle);
	const [fast, lean] = ui.radios();
	assert.equal(refText(ui.doc, fast, 'aria-labelledby'), 'Fast');
	assert.equal(refText(ui.doc, fast, 'aria-describedby'), 'Uses more memory. About 2x RAM.');
	assert.equal(lean.getAttribute('aria-describedby'), null);
});
