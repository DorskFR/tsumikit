import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('CarouselKeysMount.js');

/** @param {{ autoplay?: number }} props */
function render(props = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	});
	dom.window.HTMLElement.prototype.scrollIntoView = () => {};
	dom.window.eval(bundle);
	const { mount, flushSync, Fixture } = dom.window.__fixture;
	mount(Fixture, { target: dom.window.document.body, props });
	flushSync();
	const doc = dom.window.document;
	const key = (/** @type {Element} */ target, /** @type {string} */ k) => {
		target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
		flushSync();
	};
	const click = (/** @type {HTMLElement} */ el) => {
		el.click();
		flushSync();
	};
	const index = () => Number(doc.getElementById('index')?.textContent);
	const button = (/** @type {string} */ name) =>
		/** @type {HTMLButtonElement} */ (doc.querySelector(`button[aria-label="${name}"]`));
	const radios = () => /** @type {HTMLElement[]} */ ([...doc.querySelectorAll('.slide:not([inert]) [role="radio"]')]);
	return { dom, doc, key, click, index, button, radios, flushSync };
}

test('ArrowRight inside a SegmentedControl in a slide does not advance the slide', () => {
	const { doc, key, index, radios } = render();
	const [first] = radios();
	first.focus();
	key(first, 'ArrowRight');
	assert.equal(index(), 0);
	assert.equal(radios()[1].getAttribute('aria-checked'), 'true');
	key(radios()[1], 'End');
	assert.equal(index(), 0);
	assert.ok(doc.activeElement?.closest('.slide:not([inert])'));
});

test('arrow keys still step from the root controls and dots', () => {
	const { doc, key, index, button } = render();
	key(button('Next slide'), 'ArrowRight');
	assert.equal(index(), 1);
	key(/** @type {Element} */ (doc.querySelector('.dot[aria-current="true"]')), 'End');
	assert.equal(index(), 2);
	key(button('Previous slide'), 'Home');
	assert.equal(index(), 0);
});

test('a key already handled elsewhere is ignored', () => {
	const { dom, index, button, flushSync } = render();
	const e = new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
	e.preventDefault();
	button('Next slide').dispatchEvent(e);
	flushSync();
	assert.equal(index(), 0);
});

test('Next to the last slide keeps focus on the control and does not resume autoplay', async () => {
	const { doc, click, index, button } = render({ autoplay: 30 });
	const nextBtn = button('Next slide');
	const prevBtn = button('Previous slide');
	assert.equal(prevBtn.disabled, false);
	assert.equal(prevBtn.getAttribute('aria-disabled'), 'true');
	nextBtn.focus();
	click(nextBtn);
	click(nextBtn);
	assert.equal(index(), 2);
	assert.equal(nextBtn.disabled, false);
	assert.equal(nextBtn.getAttribute('aria-disabled'), 'true');
	assert.equal(doc.activeElement, nextBtn);
	click(nextBtn);
	assert.equal(index(), 2);
	await new Promise((r) => setTimeout(r, 120));
	assert.equal(index(), 2);
	assert.equal(doc.activeElement, nextBtn);
	assert.equal(prevBtn.hasAttribute('aria-disabled'), false);
});
