import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const src = await readFile(
	new URL('../src/lib/components/molecules/SegmentedControl.svelte', import.meta.url),
	'utf8'
);
const bundle = await buildFixture('SegmentedControlNameMount.js');

/** @param {Element} el */
function text(el) {
	let out = '';
	for (const node of el.childNodes) {
		if (node.nodeType === 3) out += ` ${node.textContent ?? ''}`;
		else if (node.nodeType === 1 && /** @type {Element} */ (node).getAttribute('aria-hidden') !== 'true')
			out += ` ${text(/** @type {Element} */ (node))}`;
	}
	return out;
}

/** @param {Element} el */
function accessibleName(el) {
	const label = el.getAttribute('aria-label');
	if (label) return label;
	return text(el).replace(/\s+/g, ' ').trim();
}

/** @param {Record<string, unknown>} props */
function render(props = {}) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	});
	dom.window.eval(bundle);
	const { mount, flushSync, Fixture } = dom.window.__fixture;
	mount(Fixture, { target: dom.window.document.body, props });
	flushSync();
	const doc = dom.window.document;
	/** @param {string} group */
	const names = (group) => [...doc.querySelectorAll(`#${group} [role="radio"]`)].map(accessibleName);
	return { doc, names };
}

for (const link of [false, true]) {
	const form = link ? 'link' : 'button';
	test(`${form} segments: a counted segment is named by its content, count included`, () => {
		const ui = render({ link });
		assert.deepEqual(ui.names('filters'), ['All 742', 'Missing 120', 'Plain']);
		for (const el of ui.doc.querySelectorAll('#filters [role="radio"]')) {
			assert.equal(el.getAttribute('aria-label'), null);
		}
	});

	test(`${form} segments: icon segments use ariaLabel, falling back to value`, () => {
		const ui = render({ link });
		assert.deepEqual(ui.names('views'), ['Grid view', 'list-view']);
	});
}

test('collapsed labels keep the label and count in the aria-label', () => {
	const ui = render({ collapse: 'mobile' });
	assert.deepEqual(ui.names('filters'), ['All 742', 'Missing 120', 'Plain']);
	assert.equal(ui.doc.querySelector('#filters [role="radio"]')?.getAttribute('aria-label'), 'All 742');
});

test('SegmentOption documents ariaLabel and warns in dev when falling back to value', () => {
	assert.match(src, /\/\*\*[^*]*\*\/\s*ariaLabel\?: string;/);
	assert.match(src, /import\.meta\.env\.DEV/);
	assert.match(src, /console\.warn\(/);
	assert.doesNotMatch(src, /aria-label=\{variant === 'icon' && !o\.label \? o\.value : o\.label\}/);
});
