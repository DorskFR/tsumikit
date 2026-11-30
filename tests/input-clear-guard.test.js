import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-input-clear-guard.js');

/** @param {Record<string, unknown>} props */
function render(props) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	const { window } = dom;
	window.eval(bundle);
	const { mount, flushSync, Fixture } = window.__fixture;
	mount(Fixture, { target: window.document.body, props });
	flushSync();
	const input = /** @type {HTMLInputElement} */ (window.document.querySelector('input'));
	return { window, flushSync, input, clearBtn: () => window.document.querySelector('.input-clear') };
}

test('Input clear button is offered on an editable input with a value', () => {
	const { clearBtn } = render({ value: 'hello' });
	assert.ok(clearBtn());
});

test('Input clear button is hidden when disabled, readonly, or inside a disabled InputGroup', () => {
	for (const props of [{ value: 'locked', disabled: true }, { value: 'locked', readonly: true }, { value: 'locked', groupDisabled: true }]) {
		const { clearBtn, input } = render(props);
		assert.equal(clearBtn(), null, JSON.stringify(props));
		assert.equal(input.value, 'locked');
	}
});

test('Input clear dispatches a bubbling input event so oninput consumers see the empty value', () => {
	/** @type {string[]} */
	const seen = [];
	/** @type {string[]} */
	const bubbled = [];
	let cleared = 0;
	const { window, flushSync, input, clearBtn } = render({
		value: 'hello',
		oninput: (/** @type {Event} */ e) => seen.push(/** @type {HTMLInputElement} */ (e.currentTarget).value),
		onclear: () => cleared++
	});
	window.document.body.addEventListener('input', (e) => bubbled.push(/** @type {HTMLInputElement} */ (e.target).value));
	const btn = clearBtn();
	assert.ok(btn);
	/** @type {HTMLElement} */ (btn).click();
	flushSync();
	assert.equal(input.value, '');
	assert.deepEqual(seen, ['']);
	assert.deepEqual(bubbled, ['']);
	assert.equal(cleared, 1);
	assert.equal(clearBtn(), null);
});
