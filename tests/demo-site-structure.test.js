import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalize, rule } from './helpers.mjs';

const read = (/** @type {string} */ p) => readFile(new URL(p, import.meta.url), 'utf8');
const [principles, dodont, looks, example] = await Promise.all([
	read('../src/routes/principles/+page.svelte'),
	read('../src/routes/principles/DoDont.svelte'),
	read('../src/routes/looks/+page.svelte'),
	read('../src/demo/framework/Example.svelte')
]);
const style = (/** @type {string} */ src) => normalize(src.slice(src.indexOf('<style>') + '<style>'.length));

test('principles are an ordered list, so each one carries its own copy of a source link or a demo action', () => {
	assert.match(principles, /<ol class="principles">\s*\{#each principles as p \(p\.id\)\}\s*<li>\s*<section id=\{anchorOf\(p\.id\)\}/);
	assert.match(principles, /<Stack as="ul" class="inbox">\s*\{#each inbox as name \(name\)\}\s*<li>/);
});

test('a do/don\'t pair is a two-item list whose verdict labels the whole example beside it', () => {
	assert.equal([...dodont.matchAll(/<Card as="li" /g)].length, 2);
	assert.match(dodont, /<ul class="pair">/);
	const css = style(dodont);
	const verdict = rule(css, '.side :global(.verdict)');
	assert.equal(verdict['grid-row'], '1 / span 2');
	assert.equal(verdict['align-self'], 'stretch');
	assert.equal(rule(css, '.side')['grid-template-columns'], '3.5rem minmax(0, 1fr)');
});

test('looks: specimen rows are labelled list items, not bare stacks of buttons', () => {
	const rows = [...looks.matchAll(/<li>\s*<Text size="xs" tone="muted" mono class="specimen-label">([^<]+)<\/Text>/g)].map((m) => m[1]);
	for (const label of ['link', 'state', 'tone', 'icon', 'split', 'toast', 'dialog']) assert.ok(rows.includes(label), `no "${label}" row`);
	assert.match(looks, /\{#each SIZES as size \(size\)\}\s*<li>\s*<Text size="xs" tone="muted" mono class="specimen-label">\{size\}<\/Text>/);
	assert.doesNotMatch(looks, /menu-preview|fake-menu/);
	const li = rule(style(looks), '.specimens > li');
	assert.equal(li['grid-template-columns'], '2.5rem minmax(0, 1fr)');
});

test('looks: one primary outside the reasoned specimens, kit breakpoints only', () => {
	const ignores = [...looks.matchAll(/tsumikit-lint-ignore one-primary -- (.+) -->/g)].map((m) => m[1]);
	assert.equal(ignores.length, 3);
	for (const why of ignores) assert.match(why, /^a look specimen: /);
	const widths = [...looks.matchAll(/@media \(max-width: ([\d.]+rem)\)/g)].map((m) => m[1]);
	assert.deepEqual([...new Set(widths)].sort(), ['39.999rem', '47.999rem', '63.999rem']);
	assert.match(looks, /\{#if !inTrigger\}<Text size="xs" tone="muted" truncate>\{option\.blurb\}<\/Text>\{\/if\}/);
});

test('looks: the sticky switcher is opaque and keyboard focus scrolls clear of it', () => {
	const css = style(looks);
	assert.equal(rule(css, '.switcher').background, 'var(--bg)');
	assert.equal(rule(css, ':global(html:has(.looks))')['scroll-padding-block-start'], 'calc(var(--sp-12) + var(--sp-2))');
	assert.match(css, /@media \(max-width: 39\.999rem\) { :global\(html:has\(\.looks\)\) { scroll-padding-block-start: calc\(2 \* var\(--sp-12\)\); }/);
});

test('an example title is plain heading text; Copy link is the one way to share it', () => {
	assert.match(example, /<Heading level=\{3\} size="sm">\{example\.meta\.title\}<\/Heading>/);
	assert.match(example, /<CopyButton text=\{link\} label="Copy link"/);
	assert.doesNotMatch(example, /<a href="#\{example\.id\}">/);
});
