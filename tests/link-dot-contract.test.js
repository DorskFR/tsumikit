import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const link = await readFile(
	new URL('../src/lib/components/atoms/Link.svelte', import.meta.url),
	'utf8'
);
const dot = await readFile(
	new URL('../src/lib/components/atoms/Dot.svelte', import.meta.url),
	'utf8'
);

test('Link defaults to accent text underlined on hover; always stays opt-in for prose', () => {
	assert.match(link, /tone = 'accent'/);
	assert.match(link, /underline = 'hover'/);
	assert.match(link, /`hover` is for navigation, lists and entity titles;\s*\/\/ use `always` for links inside running prose/);
	assert.match(link, /align = 'start'/);
	assert.match(link, /\.link \{[^}]*color: var\(--accent\);/);
	assert.match(link, /\.link \{[^}]*text-decoration: underline;/);
});

test('Link tone maps to theme tokens or inherits', () => {
	assert.match(link, /tone\?: 'accent' \| 'info' \| 'muted' \| 'inherit';/);
	assert.match(link, /\.tone-info \{\s*color: var\(--info\);/);
	assert.match(link, /\.tone-muted \{\s*color: var\(--text-muted\);/);
	assert.match(link, /\.tone-inherit \{\s*color: inherit;/);
});

test('Link underline can be hover-only or off', () => {
	assert.match(link, /underline\?: 'always' \| 'hover' \| 'none';/);
	assert.match(link, /\.underline-hover,\s*\.underline-none \{\s*text-decoration: none;/);
	assert.match(link, /\.underline-hover:hover \{\s*text-decoration: underline;/);
});

test('Link align applies to both the anchor and button forms', () => {
	assert.match(link, /align\?: 'start' \| 'center';/);
	assert.match(link, /\.link \{[^}]*text-align: start;/);
	assert.match(link, /\.align-center \{\s*text-align: center;/);
	const classAttr = /class="link tone-\{tone\} underline-\{underline\} align-\{align\} \{klass\}"/g;
	assert.equal(link.match(classAttr)?.length, 2);
});

test('Dot ring adds a halo outline that composes with glow', () => {
	assert.match(dot, /ring = false/);
	assert.match(dot, /ring\?: boolean;/);
	assert.equal(dot.match(/class:ring/g)?.length, 2);
	assert.match(dot, /\.dot\.ring \{\s*outline: 3px solid var\(--dot-ring\);/, 'the halo is an outline, so it stacks with any glow');
	assert.match(dot, /const inline = \$derived\(color \? `color: \$\{color\};` : ''\);/);
	assert.equal(dot.match(/class="dot \{color \? 'dot-colored' : `dot-\$\{status\}`\}/g)?.length, 2);
	assert.match(dot, /\.dot-colored \{\s*background: currentColor;/);
	assert.match(dot, /\.dot-colored\.glow \{\s*box-shadow: var\(--glow-current\);/);
	assert.doesNotMatch(dot, /\.ring\.glow/);
	for (const status of ['active', 'stale', 'dead', 'hibernated']) {
		assert.match(dot, new RegExp(`\\.dot-${status} \\{\\s*background: var\\(--dot-${status}\\);`));
		assert.match(dot, new RegExp(`\\.dot-${status}\\.glow \\{\\s*box-shadow: var\\(--glow-${status}\\);`));
	}
	assert.doesNotMatch(dot, /box-shadow: \$\{|background: \$\{/);
	assert.doesNotMatch(dot, /--dot-color/);
});

test('a block Link is its own line box and a full touch target with no slab, so stacked links never share a hit area', () => {
	assert.match(link, /block\?: boolean;/);
	assert.match(link, /block = false,/);
	assert.equal(link.match(/class:link-block=\{block\}/g)?.length, 2);
	assert.match(link, /\.link-block \{\s*display: flex;\s*align-items: center;\s*width: fit-content;\s*max-width: 100%;/);
	const coarse = link.slice(link.indexOf('@media (pointer: coarse)'));
	assert.match(coarse, /\.link-block \{\s*min-height: var\(--touch-target\);\s*\}/);
	assert.match(coarse, /\.link-block::before \{\s*content: none;/);
	assert.match(coarse, /\.link:not\(:global\(:is\(p, li, \[data-tsu='Text'\], \[data-tsu='Prose'\]\) \*\)\)::before \{[^}]*inset-block: var\(--touch-slab-block\);\s*inset-inline-start: var\(--touch-slab-inline\);/, 'links in running text keep the WCAG in-sentence exemption and grow no slab');
});
