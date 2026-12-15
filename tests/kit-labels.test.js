import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('KitLabelsMount.svelte.js');

/** @param {(f: any) => void} [before] */
function render(before) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	dom.window.eval(bundle);
	const f = dom.window.__fixture;
	before?.(f);
	f.mount(f.Fixture, { target: dom.window.document.body });
	f.flushSync();
	const doc = dom.window.document;
	const names = () => ({
		pages: [...doc.querySelectorAll('[data-tsu="Pagination"] [aria-label]')].map((e) => e.getAttribute('aria-label')),
		removes: [...doc.querySelectorAll('button.action')].map((b) => b.getAttribute('aria-label'))
	});
	return { f, names };
}

test('built-in labels render their English defaults', () => {
	const { names } = render();
	const n = names();
	assert.ok(n.pages.includes('Previous page'), n.pages.join(' | '));
	assert.ok(n.pages.includes('Next page'));
	assert.ok(n.pages.includes('Page 3'));
	assert.deepEqual(n.removes, ['Remove', 'Drop tag']);
});

test('setLabels overrides strings and parameterized labels; an explicit prop still wins', () => {
	const { names } = render((f) =>
		f.setLabels({ previousPage: 'Page précédente', page: (/** @type {number} */ n) => `Page n° ${n}`, remove: 'Retirer' })
	);
	const n = names();
	assert.ok(n.pages.includes('Page précédente'), n.pages.join(' | '));
	assert.ok(n.pages.includes('Page n° 3'));
	assert.ok(n.pages.includes('Next page'), 'keys left out keep the default');
	assert.deepEqual(n.removes, ['Retirer', 'Drop tag']);
});

test('a function value is re-read when the state it reads changes', () => {
	const { f, names } = render((f) =>
		f.setLabels({ nextPage: () => (f.getLocale() === 'fr' ? 'Page suivante' : 'Next page'), remove: () => (f.getLocale() === 'fr' ? 'Retirer' : 'Remove') })
	);
	assert.ok(names().pages.includes('Next page'));
	f.setLocale('fr');
	f.flushSync();
	assert.ok(names().pages.includes('Page suivante'), names().pages.join(' | '));
	assert.deepEqual(names().removes, ['Retirer', 'Drop tag']);
});

test('setLabels after mount updates rendered labels', () => {
	const { f, names } = render();
	f.setLabels({ nextPage: 'Weiter' });
	f.flushSync();
	assert.ok(names().pages.includes('Weiter'));
});

test('no component keeps a hard-coded English label that KitLabels covers', async () => {
	const files = [
		'molecules/FontScalePicker',
		'molecules/Pagination',
		'molecules/Carousel',
		'molecules/Toaster',
		'layouts/AppShell',
		'molecules/Modal',
		'molecules/Timestamp',
		'atoms/Textarea'
	];
	const literal = /(?:aria-label|label|title)="[A-Z][a-z][^"]*"/g;
	for (const name of files) {
		const src = await readFile(new URL(`../src/lib/components/${name}.svelte`, import.meta.url), 'utf8');
		const markup = src.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
		assert.deepEqual(markup.match(literal) ?? [], [], name);
	}
});
