import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('KitLabelPropsMount.svelte.js');

/** @param {(f: any) => void} [before] */
function render(before) {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
	dom.window.eval(bundle);
	const f = dom.window.__fixture;
	before?.(f);
	f.mount(f.Fixture, { target: dom.window.document.body });
	f.flushSync();
	const doc = dom.window.document;
	/** @param {string} id */
	const spin = (id) => {
		const el = /** @type {Element} */ (doc.querySelector(`#${id} [data-tsu="Spinner"]`));
		return { label: el.getAttribute('aria-label'), hidden: el.getAttribute('aria-hidden') };
	};
	const read = () => ({
		copy: doc.querySelector('#copy button')?.getAttribute('aria-label'),
		copyProp: doc.querySelector('#copy-prop button')?.getAttribute('aria-label'),
		scrim: doc.querySelector('#scrim button')?.getAttribute('aria-label'),
		loadMore: doc.querySelector('#loadmore')?.textContent?.replace(/\s+/g, ' ').trim(),
		spin
	});
	return { f, read };
}

test('English prop defaults render unchanged without setLabels', () => {
	const { read } = render();
	const r = read();
	assert.equal(r.copy, 'Copy');
	assert.equal(r.scrim, 'Close');
	assert.equal(r.loadMore, 'Failed to load Retry');
	assert.deepEqual(r.spin('spin-default'), { label: 'Loading', hidden: null });
});

test('setLabels translates prop defaults; an explicit prop still wins', () => {
	const { read } = render((f) => f.setLabels({ copy: 'Copier', close: 'Fermer', failedToLoad: 'Échec', retry: 'Réessayer', loading: 'Chargement' }));
	const r = read();
	assert.equal(r.copy, 'Copier');
	assert.equal(r.copyProp, 'Copier');
	assert.equal(r.scrim, 'Fermer');
	assert.equal(r.loadMore, 'Échec Réessayer');
	assert.deepEqual(r.spin('spin-default'), { label: 'Chargement', hidden: null });
	assert.deepEqual(r.spin('spin-prop'), { label: 'Syncing', hidden: null });
});

test('prop defaults follow a locale switch after mount', () => {
	const { f, read } = render((f) => f.setLabels({ close: () => (f.getLocale() === 'fr' ? 'Fermer' : 'Close') }));
	assert.equal(read().scrim, 'Close');
	f.setLocale('fr');
	f.flushSync();
	assert.equal(read().scrim, 'Fermer');
});

test('Spinner: decorative and label="" hide it, label={undefined} keeps announcing the default', () => {
	const { read } = render();
	const r = read();
	assert.deepEqual(r.spin('spin-decorative'), { label: null, hidden: 'true' });
	assert.deepEqual(r.spin('spin-decorative-label'), { label: null, hidden: 'true' });
	assert.deepEqual(r.spin('spin-empty'), { label: '', hidden: 'true' });
	assert.deepEqual(r.spin('spin-undefined'), { label: 'Loading', hidden: null });
	assert.deepEqual(r.spin('spin-icon-decorative').hidden, 'true');
});

test('no component prop defaults to an English string literal', async () => {
	const root = new URL('../src/lib/components/', import.meta.url);
	const entries = await readdir(root, { recursive: true });
	const literal = /^\s*\w*(?:Label|label|Title|title|placeholder|Help|Hint|empty|Description)\s*=\s*'[^']+',?$/gm;
	const allowed = ['organisms/FilterSearchBar.svelte'];
	/** @type {string[]} */
	const found = [];
	for (const rel of entries.filter((e) => e.endsWith('.svelte'))) {
		if (allowed.includes(rel)) continue;
		const src = await readFile(new URL(rel, root), 'utf8');
		for (const m of src.match(literal) ?? []) found.push(`${rel}: ${m.trim()}`);
	}
	assert.deepEqual(found, []);
});
