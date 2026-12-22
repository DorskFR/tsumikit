import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { rule } from './helpers.mjs';

/** @param {string} name */
const component = (name) =>
	readFile(new URL(`../src/lib/components/${name}`, import.meta.url), 'utf8');

const [button, iconButton, selectButton, popover, copyButton, fileButton, cluster, variables] =
	await Promise.all([
		component('atoms/Button.svelte'),
		component('molecules/IconButton.svelte'),
		component('molecules/SelectButton.svelte'),
		component('molecules/Popover.svelte'),
		component('molecules/CopyButton.svelte'),
		component('molecules/FileButton.svelte'),
		component('layouts/Cluster.svelte'),
		readFile(new URL('../src/lib/styles/tokens.css', import.meta.url), 'utf8')
	]);

const BOX_PROP = /box\?: 'xs' \| 'sm' \| 'md' \| 'lg'/;
const HIT_PROP = /hitArea\?: 'auto' \| 'compact'/;
const HIT_SLAB_BLOCK =
	/inset-block: max\(min\(0px, calc\(\(100% - var\(--touch-target\)\) \/ 2\)\), calc\(var\(--sp-3\) \/ -2 - var\(--edge-width\)\)\);/;
const HIT_SLAB_INLINE =
	/inset-inline-start: max\(min\(0px, calc\(\(100% - var\(--touch-target\)\) \/ 2\)\), calc\(-1 \* var\(--sp-1\)\)\);\s*inset-inline-end: 0;/;

test('box scale tokens derive from the control-height scale', () => {
	assert.match(variables, /--box-xs: [\d.]+rem;/);
	assert.match(variables, /--box-sm: var\(--control-height-compact\);/);
	assert.match(variables, /--box-md: [\d.]+rem;/);
	assert.match(variables, /--box-lg: var\(--control-height-large\);/);
	assert.match(variables, /--touch-target: \d+px;/);
});

test('every icon-ish control exposes the shared box scale and hitArea', () => {
	for (const source of [button, iconButton, selectButton, popover, copyButton, fileButton]) {
		assert.match(source, BOX_PROP);
		assert.match(source, HIT_PROP);
	}
	for (const source of [iconButton, selectButton, copyButton]) {
		assert.match(source, /{box}/);
		assert.match(source, /{hitArea}/);
	}
});

test('Button box/square/chip render square, padding-less, non-flexing boxes', () => {
	assert.doesNotMatch(button, /--btn-box/);
	assert.match(button, /\.btn-box\s*{[^}]*padding: 0;[^}]*flex: none;/s);
	for (const b of ['xs', 'sm', 'md', 'lg']) {
		assert.ok(button.includes(`class:btn-box-${b}={box === '${b}'}`), b);
		assert.match(
			button,
			new RegExp(`\\.btn-box-${b}\\s*{\\s*width: var\\(--box-${b}\\);\\s*min-width: var\\(--box-${b}\\);\\s*height: var\\(--box-${b}\\);\\s*min-height: var\\(--box-${b}\\);`)
		);
	}
	assert.match(button, /square\?: boolean/);
	assert.match(button, /\.btn-square\s*{[^}]*width: var\(--control-height-default\);[^}]*padding: 0;/s);
	assert.match(button, /\.btn-square\.btn-control-md\s*{[^}]*width: var\(--control-height-default\);/s);
	assert.match(button, /\.btn-chip\s*{[^}]*height: var\(--control-height-default\);/s);
	assert.match(button, /\.btn-icon\s*{[^}]*min-width: var\(--box-md\);/s);
});

test('Popover and FileButton own the same box geometry on their native element', () => {
	assert.doesNotMatch(popover + fileButton, /--pop-box|--file-box|--pop-trigger-pad/);
	assert.match(popover, /\.pop-trigger\.trigger-box\s*{[^}]*padding: 0;[^}]*flex: none;/s);
	assert.match(popover, /:where\(\.pop-trigger:not\(\.bare\)\)\s*{[^}]*min-width: var\(--box-sm\);/s);
	assert.match(fileButton, /\.file-btn\.box\s*{[^}]*padding: 0;[^}]*flex: none;/s);
	for (const b of ['xs', 'sm', 'md', 'lg']) {
		const square = `\\s*{\\s*width: var\\(--box-${b}\\);\\s*min-width: var\\(--box-${b}\\);\\s*height: var\\(--box-${b}\\);\\s*min-height: var\\(--box-${b}\\);`;
		assert.ok(popover.includes(`class:trigger-box-${b}={box === '${b}'}`), b);
		assert.match(popover, new RegExp(`\\.pop-trigger\\.trigger-box-${b}${square}`));
		assert.ok(fileButton.includes(`class:box-${b}={box === '${b}'}`), b);
		assert.match(fileButton, new RegExp(`\\.file-btn\\.box-${b}${square}`));
	}
	assert.match(fileButton, /const onlyIcon = \$derived\(iconOnly \|\| box !== undefined\)/);
	assert.match(copyButton, /const labelShown = \$derived\(showLabel \?\? box === undefined\)/);
});

test('coarse pointers get a 44px hit slab only inside @media (pointer: coarse)', () => {
	for (const source of [button, popover, fileButton]) {
		const coarse = source.match(/@media \(pointer: coarse\)\s*{([\s\S]*?)\n\t}/);
		assert.ok(coarse, 'has a coarse-pointer block');
		assert.match(coarse[1], HIT_SLAB_BLOCK);
		assert.match(coarse[1], HIT_SLAB_INLINE);
		assert.doesNotMatch(coarse[1], /::after\s*{[^}]*\binset:/);
		assert.match(coarse[1], /:not\([^)]*hit-compact\)/);
		assert.doesNotMatch(source.replace(coarse[0], ''), /var\(--touch-target\)/);
	}
	assert.match(button, /class:hit-compact={hitArea === 'compact'}/);
	assert.match(popover, /class:hit-compact={hitArea === 'compact'}/);
	assert.match(fileButton, /class:hit-compact={hitArea === 'compact'}/);
});

test('IconButton glyphSize sizes SVG and text glyphs alike', () => {
	assert.match(iconButton, /glyphSize\?: number \| string/);
	assert.match(iconButton, /const emojiCss = \$derived\(glyphCss \?\? `\${Math\.round\(\(size \* 4\) \/ 3\)}px`\)/);
	assert.match(iconButton, /<span class="emoji" style="font-size: {emojiCss}"/);
	assert.match(iconButton, /<span class="glyph" style="font-size: {glyphCss}"><Icon name={icon} {spin} {filled} \/><\/span>/);
});

test('Button collapseLabel hides data-label children and names the button from them', () => {
	assert.match(button, /collapseLabel\?: 'never' \| 'mobile' \| 'container'/);
	assert.match(button, /@media \(max-width: 39\.999rem\)\s*{\s*\.btn-collapse-mobile :global\(\[data-label\]\)\s*{\s*display: none;/s);
	assert.match(button, /@container \(max-width: 30rem\)\s*{\s*\.btn-collapse-container :global\(\[data-label\]\)\s*{\s*display: none;/s);
	assert.match(button, /if \(!el \|\| collapseLabel === 'never' \|\| explicitName\) return;/);
	assert.match(button, /hiddenLabel = labels \? withCount\(labels\) : undefined;/);
	assert.match(button, /new MutationObserver\(sync\)/);
});

test('Cluster stackAt is a self-contained container query that stacks children full-width', () => {
	assert.match(cluster, /stackAt\?: 'xs' \| 'sm' \| 'md' \| 'lg'/);
	assert.match(cluster, /\.cluster-stack\s*{\s*container-type: inline-size;/s);
	for (const [tier, width] of [['xs', '18rem'], ['sm', '30rem'], ['md', '40rem'], ['lg', '48rem']]) {
		assert.match(
			cluster,
			new RegExp(`@container \\(max-width: ${width}\\)\\s*{\\s*\\.stack-${tier} > :global\\(\\*\\)\\s*{\\s*flex: 1 1 100%;`, 's')
		);
	}
});

test('Button chip sizes to its text and only squares up for a lone glyph', () => {
	assert.match(button, /\.btn-chip\s*{[^}]*width: auto;[^}]*padding: 0 var\(--sp-2\);/s);
	assert.match(button, /\.btn-chip:has\(> :global\(svg\):only-child\)\s*{\s*width: var\(--control-height-default\);\s*padding: 0;/);
});

test('the chrome-less Popover trigger floors at the sm box and yields its size to triggerClass (TSU-102)', () => {
	const def = rule(popover, ':where(.pop-trigger:not(.bare))');
	assert.equal(def['min-height'], 'var(--box-sm)');
	assert.equal(def['min-width'], 'var(--box-sm)');
	assert.equal(def.padding, 'var(--sp-1)');
	assert.equal(def['min-height'].includes('--box-md'), false);
	// The 24px floor and the 44px coarse-pointer target stay on the absolute slab, off the box.
	const slab = rule(popover, '.pop-trigger:not(.canonical, .hit-compact)::after');
	assert.equal(slab['inset-block'], 'var(--hit-slab-block)');
	assert.equal(slab['inset-inline-start'], 'var(--hit-slab-inline)');
	assert.equal(slab['inset-inline-end'], '0');
	assert.equal(slab.inset, undefined);
	assert.equal(slab.height, undefined);
	const coarse = popover.slice(popover.indexOf('@media (pointer: coarse) {\n\t\t.pop-trigger'));
	const touch = rule(coarse, '.pop-trigger:not(.hit-compact)::after');
	assert.equal(touch['inset-block'], 'max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(var(--sp-3) / -2 - var(--edge-width)))');
	const bare = rule(coarse, '.pop-trigger.bare:not(.hit-compact)::after');
	assert.equal(bare['inset-block'], 'max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(var(--sp-3) / -2))', 'a borderless bare trigger caps at the plain half gap');
	assert.equal(touch['inset-inline-start'], 'max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(-1 * var(--sp-1)))');
	assert.equal(touch['inset-inline-end'], '0');
});
