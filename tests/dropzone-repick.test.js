import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('mount-dropzone-repick.js');

test('Dropzone clears its file input after each pick so re-picking the same file fires change again', () => {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	const { window } = dom;
	window.eval(bundle);
	const { mount, flushSync, Dropzone } = window.__fixture;
	/** @type {string[][]} */
	const picks = [];
	mount(Dropzone, { target: window.document.body, props: { onfiles: (/** @type {File[]} */ fs) => picks.push(fs.map((f) => f.name)) } });
	flushSync();
	const input = /** @type {HTMLInputElement} */ (window.document.querySelector('input[type="file"]'));
	assert.ok(input);
	const file = new window.File(['x'], 'a.png', { type: 'image/png' });
	let value = '';
	/** @type {string[]} */
	const writes = [];
	Object.defineProperty(input, 'files', { configurable: true, get: () => (value ? [file] : []) });
	Object.defineProperty(input, 'value', {
		configurable: true,
		get: () => value,
		set: (v) => {
			writes.push(v);
			value = v;
		}
	});
	for (let i = 0; i < 2; i++) {
		value = 'C:\\fakepath\\a.png';
		input.dispatchEvent(new window.Event('change', { bubbles: true }));
		flushSync();
		assert.equal(value, '', `input reset after pick ${i + 1}`);
	}
	assert.equal(JSON.stringify(picks), JSON.stringify([['a.png'], ['a.png']]));
	assert.deepEqual(writes, ['', '']);
});
