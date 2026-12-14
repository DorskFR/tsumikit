import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import config from './design-gate/check.config.mjs';
import manifest, { FAMILIES, ROUTE_SKIPS } from './design-gate/manifest.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const GATE = join(REPO, 'tests/design-gate');
const NOT_DEMOS = new Set(['framework', 'fixtures']);

/** @param {string} dir */
const dirs = (dir) => readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory());
const views = new Map(manifest.entries.map((e) => [resolve(GATE, e.view), e]));

describe('the Tsumikit design-gate manifest covers the whole demo', () => {
	test('every demo family is one the demo shows', () => {
		assert.deepEqual(dirs(join(REPO, 'src/demo')).filter((d) => !NOT_DEMOS.has(d)).sort(), [...FAMILIES].sort());
	});

	test('every example has an entry', () => {
		const examples = FAMILIES.flatMap((f) =>
			dirs(join(REPO, 'src/demo', f)).flatMap((c) =>
				readdirSync(join(REPO, 'src/demo', f, c))
					.filter((x) => x.endsWith('.svelte'))
					.map((x) => join(REPO, 'src/demo', f, c, x))
			)
		);
		assert.ok(examples.length > 400, `${examples.length} examples`);
		const missing = examples.filter((x) => !views.has(x));
		assert.deepEqual(missing, [], 'demo examples without a manifest entry');
	});

	test('every route page has an entry, and only the listed ones are skipped', () => {
		/** @param {string} dir @returns {string[]} */
		const walk = (dir) =>
			readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : d.name === '+page.svelte' ? [join(dir, d.name)] : []));
		const pages = walk(join(REPO, 'src/routes'));
		assert.ok(pages.includes(join(REPO, 'src/routes/(demo)/composition/+page.svelte')));
		for (const p of pages) assert.ok(views.has(p), `${p} has no entry`);
		const skipped = manifest.entries.filter((e) => e.skip).map((e) => resolve(GATE, e.view));
		assert.deepEqual(skipped.sort(), Object.keys(ROUTE_SKIPS).map((r) => join(REPO, 'src/routes', r)).sort());
	});

	test('every entry renders at phone and desktop in the default theme, light and two contrasting themes', () => {
		assert.ok(manifest.entries.every((e) => !e.viewports && !e.themes));
		assert.equal(manifest.baseTheme, 'dark');
		assert.ok(config.themes.includes('dark') && config.themes.includes('light'));
		assert.ok(config.themes.filter((t) => t !== 'dark' && t !== 'light').length >= 2);
		assert.equal(new Set(manifest.entries.map((e) => e.id)).size, manifest.entries.length);
	});
});
