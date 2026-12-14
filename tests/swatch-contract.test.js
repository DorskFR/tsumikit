import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { compile, preprocess } from 'svelte/compiler';
import { hasDecl, normalize, readDocs } from './helpers.mjs';
import { demoed, readDemo } from './helpers/demo-source.js';

/** @param {string} p */
const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const [swatch, index, readme, page] = await Promise.all([
	read('../src/lib/components/atoms/Swatch.svelte'),
	read('../src/lib/index.ts'),
	readDocs('components.md'),
	readDemo(),
]);
const css = swatch.slice(swatch.indexOf('<style>'));
const flat = normalize(swatch);

test('Swatch is exported, documented and demoed', async () => {
	assert.match(index, /export \{ default as Swatch \} from '\.\/components\/atoms\/Swatch\.svelte';/);
	assert.match(readme, /Swatch \(colour chip:/);
	assert.ok(await demoed('Swatch'));
	assert.match(page, /<Swatch[^>]*interactive[^>]*aria-pressed|<Swatch\s[^>]*interactive/);
});

test('Swatch prop surface: colour, Dot/Badge size scale, shape, label, selected, interactive', () => {
	assert.match(swatch, /color: string;/);
	assert.match(swatch, /size\?: ControlSize;/);
	assert.match(swatch, /shape\?: 'circle' \| 'square';/);
	assert.match(swatch, /label\?: string;/);
	assert.match(swatch, /selected\?: boolean;/);
	assert.match(swatch, /interactive\?: boolean;/);
	assert.match(swatch, /onclick\?: \(e: MouseEvent\) => void;/);
	assert.match(swatch, /size = 'md'/);
	assert.match(swatch, /shape = 'circle'/);
	assert.match(swatch, /selected = false/);
	assert.match(swatch, /interactive = false/);
	assert.match(flat, /\.\.\.rest \}: Omit<HTMLAttributes<HTMLElement>, keyof Own> & Own = \$props\(\);/);
});

test('Swatch root carries the anchor attribute, class passthrough and the inline colour', () => {
	assert.match(swatch, /data-tsu="Swatch"/);
	assert.match(swatch, /class="swatch \{klass\}"/);
	assert.match(swatch, /style:background=\{color\}\s*style:color=\{color\}/);
	assert.match(swatch, /\{\.\.\.rest\}/);
	assert.doesNotMatch(swatch, /--swatch-/);
});

test('Swatch polymorphism: span by default, button when interactive', () => {
	assert.match(swatch, /this=\{interactive \? 'button' : 'span'\}/);
	assert.match(swatch, /type=\{interactive \? 'button' : undefined\}/);
	assert.match(swatch, /aria-pressed=\{interactive \? selected : undefined\}/);
	assert.match(swatch, /onclick=\{interactive \? onclick : undefined\}/);
});

test('Swatch a11y: label → role=img + aria-label, no label → aria-hidden, buttons always named', () => {
	assert.match(swatch, /role=\{!interactive && label \? 'img' : undefined\}/);
	assert.match(swatch, /aria-hidden=\{!interactive && !label \? 'true' : undefined\}/);
	assert.match(swatch, /aria-label=\{interactive \? \(label \?\? color\) : label\}/);
});

test('Swatch uses only tokens: hairline border, radii, selection ring, focus ring', () => {
	assert.equal(hasDecl(css, '.swatch', 'border', 'var(--edge-width) solid var(--border)'), true);
	assert.equal(hasDecl(css, '.swatch', 'border-radius', 'var(--r-pill)'), true);
	assert.equal(hasDecl(css, '.square', 'border-radius', 'var(--r-sm)'), true);
	assert.equal(hasDecl(css, '.swatch', 'width', '1rem'), true);
	assert.equal(hasDecl(css, '.sm', 'width', '0.75rem'), true);
	assert.equal(hasDecl(css, '.sm', 'font-size', '0.45rem'), true);
	assert.equal(hasDecl(css, '.lg', 'width', '1.5rem'), true);
	assert.equal(hasDecl(css, '.lg', 'font-size', 'var(--icon-sm)'), true);
	assert.equal(hasDecl(css, '.swatch', 'font-size', 'var(--fs-xs)'), true);
	assert.match(css, /\.selected \{[^}]*border-color: var\(--text\);/);
	assert.match(css, /\.selected \{[^}]*box-shadow: var\(--ring-selected\);/);
	assert.match(css, /\.interactive \{[^}]*cursor: pointer;/);
	assert.match(css, /\.interactive:focus-visible \{[^}]*outline: var\(--focus-ring\);/);
	assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i);
	assert.doesNotMatch(css, /\b(?:rgb|hsl)a?\(/);
});

test('a glyph on the swatch takes black or white ink from the swatch colour', () => {
	assert.match(swatch, /\{#if children\}<span class="swatch-ink">\{@render children\(\)\}<\/span>\{\/if\}/);
	assert.match(css, /\.swatch-ink \{\s*color: var\(--text\);\s*color: color\(from currentColor srgb-linear clamp\(0, \(0\.179 - /);
});

test('an interactive swatch is a 24px target on every pointer without growing into its neighbours', () => {
	assert.match(css, /\.interactive \{\s*position: relative;\s*\}/);
	assert.match(css, /\.interactive::before \{[^}]*inset: min\(0px, calc\(\(100% - var\(--box-xs\)\) \/ 2\)\);/);
	assert.doesNotMatch(css, /touch-slab|hit-slab/);
});

test('Swatch compiles for client and server', async () => {
	const { code } = await preprocess(swatch, vitePreprocess(), { filename: 'Swatch.svelte' });
	for (const generate of /** @type {const} */ (['client', 'server'])) {
		const out = compile(code, { generate, filename: 'Swatch.svelte' });
		assert.equal(out.warnings.length, 0, `${generate}: ${out.warnings.map((w) => w.message).join('; ')}`);
	}
});
