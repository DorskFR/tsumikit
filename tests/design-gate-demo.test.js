import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import config from './design-gate/check.config.mjs';
import manifest, { DEMO_PREVIEW, FAMILIES, ROUTE_SKIPS } from './design-gate/manifest.mjs';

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

describe('demo examples render in the demo page\'s preview container', () => {
	/** @param {string} file */
	const previewRules = (file) =>
		[...readFileSync(file, 'utf8').matchAll(/^\t\.example__preview[^{]*\{[^}]*\}/gm)].map((m) => m[0].replace(/\s+/g, ' ')).join('\n');

	test('every demo example is wrapped, route pages are not', () => {
		for (const e of manifest.entries) {
			const demo = resolve(GATE, e.view).startsWith(join(REPO, 'src/demo/'));
			assert.equal(e.wrapper, demo ? DEMO_PREVIEW : undefined, e.id);
		}
	});

	test('the wrapper styles the preview exactly like src/demo/framework/Example.svelte', () => {
		const demo = previewRules(join(REPO, 'src/demo/framework/Example.svelte'));
		assert.ok(demo.includes('.example__preview--stack'), 'Example.svelte still has the preview layouts');
		assert.equal(previewRules(resolve(GATE, DEMO_PREVIEW)), demo);
	});
});
