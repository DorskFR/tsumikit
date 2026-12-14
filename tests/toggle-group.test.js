import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-toggle-group.svelte.js');

/** @param {Record<string, unknown>} init */
function render(init = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	dom.window.eval(bundle);
	const { mount, flushSync, Fixture, props } = dom.window.__fixture;
	const live = props({ changes: [], ...init });
	mount(Fixture, { target: dom.window.document.body, props: live });
	flushSync();
	const root = /** @type {HTMLElement} */ (dom.window.document.querySelector('[data-tsu="ToggleGroup"]'));
	const chips = () => /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('[data-tsu="Toggle"]')]);
	const chip = (/** @type {string} */ text) => /** @type {HTMLButtonElement} */ (chips().find((b) => b.textContent?.includes(text)));
	const click = (/** @type {HTMLElement} */ el) => {
		el.click();
		flushSync();
	};
	return { root, chips, chip, click, props: live, flush: flushSync };
}

test('a labelled group of pressed toggles; rest props and class reach the root', () => {
	const r = render({ value: ['hold'] });
	assert.equal(r.root.getAttribute('role'), 'group');
	assert.equal(r.root.getAttribute('aria-label'), 'Quick actions');
	assert.equal(r.root.dataset.testid, 'qa');
	assert.ok(r.root.classList.contains('extra') && r.root.classList.contains('equal'));
	assert.deepEqual(
		r.chips().map((b) => [b.textContent?.trim(), b.getAttribute('aria-pressed'), b.type]),
		[
			['Merge', 'false', 'button'],
			['Hold', 'true', 'button'],
			['Stale', 'false', 'button']
		]
	);
	assert.ok(r.chip('Hold').querySelector('[data-tsu="Icon"], svg'), 'icon renders');
	assert.ok(r.chip('Hold').classList.contains('tone-warn'));
	assert.ok(r.chip('Merge').classList.contains('tone-ok'));
	assert.ok(r.chip('Stale').disabled);
});

test('each option toggles on its own; value keeps items order and onchange reports it', () => {
	const r = render({ value: ['hold'] });
	r.click(r.chip('Merge'));
	assert.deepEqual([...r.props.value], ['merge', 'hold']);
	assert.equal(r.chip('Merge').getAttribute('aria-pressed'), 'true');
	r.click(r.chip('Hold'));
	assert.deepEqual([...r.props.value], ['merge']);
	assert.equal(r.chip('Hold').getAttribute('aria-pressed'), 'false');
	r.click(r.chip('Stale'));
	assert.deepEqual(
		r.props.changes.map((/** @type {string[]} */ c) => [...c]),
		[['merge', 'hold'], ['merge']]
	);
});

test('a parent drives the pressed set; disabled turns off every option', () => {
	const r = render();
	r.props.value = ['hold', 'merge'];
	r.flush();
	assert.deepEqual(r.chips().map((b) => b.getAttribute('aria-pressed')), ['true', 'true', 'false']);
	r.props.disabled = true;
	r.flush();
	assert.ok(r.chips().every((b) => b.disabled));
});
