import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';
import { hasDecl, normalize, readDocs } from './helpers.mjs';
import { demoed, readDemo } from './helpers/demo-source.js';

/** @param {string} p */
const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const [source, button, index, docs, page, bundle] = await Promise.all([
	read('../src/lib/components/molecules/ButtonGroup.svelte'),
	read('../src/lib/components/atoms/Button.svelte'),
	read('../src/lib/index.ts'),
	readDocs('components.md'),
	readDemo(),
	buildFixture('mount-button-group.js')
]);
const style = source.slice(source.indexOf('<style>'));

const TABBABLE = 'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])';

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
	const root = /** @type {HTMLElement} */ (doc.querySelector('[data-tsu="ButtonGroup"]'));
	const [launch, edit, discard] = /** @type {HTMLButtonElement[]} */ (
		Array.from(root.querySelectorAll('[data-tsu="Button"]'))
	);
	const outside = /** @type {HTMLButtonElement} */ (doc.getElementById('outside'));
	return { doc, root, launch, edit, discard, outside, flush: flushSync };
}

test('the root is a labelled group that spreads rest, class and style', () => {
	assert.match(normalize(source), /<div \{\.\.\.rest\} data-tsu="ButtonGroup" role="group" aria-label=\{label\} class="bgroup \{klass\}"/);
	assert.match(normalize(source), /\.\.\.rest \}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = \$props\(\);/);
	const ui = render({ rootProps: { 'data-journey': 'draft-row', class: 'end', style: 'margin: 0' } });
	assert.equal(ui.root.getAttribute('role'), 'group');
	assert.equal(ui.root.getAttribute('aria-label'), 'Draft actions');
	assert.equal(ui.root.getAttribute('data-journey'), 'draft-row');
	assert.ok(ui.root.classList.contains('bgroup'));
	assert.ok(ui.root.classList.contains('end'));
	assert.equal(ui.root.style.margin, '0px');
});

test('every segment is its own tab stop in DOM order, with no roving radio', () => {
	const ui = render();
	assert.deepEqual(Array.from(ui.root.querySelectorAll(TABBABLE)), [ui.launch, ui.edit, ui.discard]);
	assert.equal(ui.root.querySelector('[role="radio"], [role="radiogroup"]'), null);
	assert.equal(ui.root.getAttribute('tabindex'), null);
	assert.doesNotMatch(source, /onkeydown|tabindex/);
});

test('segments keep their own variant, click handler, disabled and busy states', () => {
	/** @type {string[]} */
	const fired = [];
	const ui = render({
		launching: true,
		editDisabled: true,
		onlaunch: () => fired.push('launch'),
		onedit: () => fired.push('edit'),
		ondiscard: () => fired.push('discard')
	});
	assert.ok(ui.launch.classList.contains('btn-primary'));
	assert.ok(ui.discard.classList.contains('btn-danger'));
	assert.ok(!ui.edit.classList.contains('btn-primary') && !ui.edit.classList.contains('btn-danger'));
	assert.equal(ui.launch.getAttribute('aria-busy'), 'true');
	assert.equal(ui.edit.disabled, true);
	ui.launch.click();
	ui.edit.click();
	ui.discard.click();
	ui.flush();
	assert.deepEqual(fired, ['discard']);
	assert.deepEqual(Array.from(ui.root.querySelectorAll(TABBABLE)), [ui.launch, ui.discard]);
});

test('size and control reach every segment through context; a segment size wins; outside Buttons are untouched', () => {
	const sm = render({ size: 'sm' });
	for (const b of [sm.launch, sm.edit, sm.discard]) assert.ok(b.classList.contains('btn-sm'));
	assert.ok(!sm.outside.classList.contains('btn-sm'));
	const mixed = render({ size: 'sm', launchSize: 'lg' });
	assert.ok(mixed.launch.classList.contains('btn-lg'));
	assert.ok(mixed.edit.classList.contains('btn-sm'));
	const md = render();
	for (const b of [md.launch, md.edit, md.discard]) {
		assert.ok(!b.classList.contains('btn-sm') && !b.classList.contains('btn-lg'));
		assert.ok(!b.classList.contains('btn-control'));
	}
	const control = render({ control: true });
	for (const b of [control.launch, control.edit, control.discard]) assert.ok(b.classList.contains('btn-control'));
	assert.ok(!control.outside.classList.contains('btn-control'));
});

test('collapseLabels reaches the segments, which name themselves from the hidden label', () => {
	const ui = render({ collapseLabels: 'container' });
	for (const b of [ui.launch, ui.edit, ui.discard]) assert.ok(b.classList.contains('btn-collapse-container'));
	assert.equal(ui.launch.getAttribute('aria-label'), 'Launch');
	assert.equal(ui.discard.getAttribute('aria-label'), 'Discard');
	assert.ok(!ui.outside.classList.contains('btn-collapse-container'));
	const mobile = render({ collapseLabels: 'mobile' });
	assert.ok(mobile.edit.classList.contains('btn-collapse-mobile'));
	const never = render();
	assert.ok(!never.edit.classList.contains('btn-collapse-container'));
	assert.equal(never.edit.getAttribute('aria-label'), null);
});

test('Button reads the group context, its own props first', () => {
	assert.match(button, /const group = getButtonGroupContext\(\);/);
	assert.match(button, /const sized = \$derived\(sizeProp \?\? group\?\.size\);/);
	assert.match(button, /const control = \$derived\(controlProp \?\? group\?\.control \?\? false\);/);
	assert.match(button, /const collapseLabel = \$derived\(collapseLabelProp \?\? group\?\.collapseLabel \?\? 'never'\);/);
});

test('one outer radius, square inner corners and a single overlapped divider', () => {
	assert.ok(hasDecl(style, '.bgroup > :global(.btn)', 'border-radius', '0'));
	assert.ok(hasDecl(style, '.bgroup > :global(.btn:first-child)', 'border-start-start-radius', 'var(--r-md)'));
	assert.ok(hasDecl(style, '.bgroup > :global(.btn:first-child)', 'border-end-start-radius', 'var(--r-md)'));
	assert.ok(hasDecl(style, '.bgroup > :global(.btn:last-child)', 'border-start-end-radius', 'var(--r-md)'));
	assert.ok(hasDecl(style, '.bgroup > :global(.btn:last-child)', 'border-end-end-radius', 'var(--r-md)'));
	assert.ok(hasDecl(style, '.bgroup > :global(.btn) + :global(.btn)', 'margin-inline-start', 'calc(-1 * var(--edge-width))'));
	assert.ok(
		hasDecl(
			style,
			'.bgroup > :global(.btn-primary) + :global(.btn-primary)',
			'border-inline-start-color',
			'color-mix(in srgb, var(--text-on-accent) 35%, transparent)'
		)
	);
	assert.ok(hasDecl(style, '.bgroup > :global(.btn:focus-visible)', 'z-index', '2'));
});

test('the group never overflows its container: it caps at 100% and labelled segments may shrink', () => {
	assert.ok(hasDecl(style, '.bgroup', 'max-width', '100%'));
	assert.ok(hasDecl(style, '.bgroup', 'min-width', '0'));
	assert.ok(hasDecl(style, '.bgroup > :global(.btn:not(.btn-icon, .btn-box, .btn-square, .btn-chip))', 'min-width', '0'));
});

test('tokens only: no literal colours and no custom property declared', () => {
	assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
	assert.doesNotMatch(source, /(?:^|[\s;{"])--[a-z][a-z0-9-]*\s*:|style:--/);
});

test('it is exported, documented and demoed', async () => {
	assert.match(index, /export \{ default as ButtonGroup \} from '\.\/components\/molecules\/ButtonGroup\.svelte';/);
	assert.match(docs, /### ButtonGroup/);
	assert.ok(await demoed('ButtonGroup'));
	assert.match(page, /<ButtonGroup[^>]*collapseLabels="container"/);
});
