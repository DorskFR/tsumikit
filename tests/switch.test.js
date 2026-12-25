import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-switch.js');

test('a Switch always shows the value its app holds, whoever changes it on a click', () => {
	const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
	dom.window.eval(bundle);
	const { mount, flushSync, Fixture } = dom.window.__fixture;
	const doc = dom.window.document;
	mount(Fixture, { target: doc.body });
	flushSync();
	for (let click = 1; click <= 3; click++) {
		for (const name of ['stored', 'bound', 'refused', 'both']) {
			const knob = /** @type {HTMLElement} */ (doc.querySelector(`[aria-label="${name}"]`));
			knob.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
			flushSync();
			const held = JSON.parse(doc.querySelector('output')?.textContent ?? '{}')[name];
			assert.equal(held, name === 'refused' || click % 2 === 0, `${name}, click ${click}: value`);
			assert.equal(knob.getAttribute('aria-checked'), String(held), `${name}, click ${click}: knob`);
		}
	}
});
