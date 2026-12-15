import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const tokens = await readFile(new URL('../src/lib/styles/tokens.css', import.meta.url), 'utf8');

function coarseRoot() {
	const at = tokens.indexOf('@media (pointer: coarse)');
	assert.ok(at > -1, 'tokens.css has a coarse-pointer block');
	const open = tokens.indexOf(':root {', at);
	return tokens.slice(open, tokens.indexOf('}', open));
}

test('coarse pointers: md controls and md/lg boxes are 44px targets', () => {
	const block = coarseRoot();
	assert.match(block, /--control-height-default: var\(--touch-target\);/);
	assert.match(block, /--box-md: var\(--touch-target\);/);
	assert.match(tokens, /--box-lg: var\(--control-height-large\);/, 'lg boxes line up with lg controls');
});

test('coarse pointers: compact slabs reach the full touch target', () => {
	assert.match(coarseRoot(), /--touch-target-compact: var\(--touch-target\);/);
});

test('coarse pointers keep sm compact so sm toolbars line up', () => {
	const block = coarseRoot();
	assert.doesNotMatch(block, /--control-height-compact|--box-sm|--box-xs/);
});

test('coarse pointers: pill tabs keep the track at the 44px row and reach the target with a slab over its padding', async () => {
	const tabs = await readFile(new URL('../src/lib/components/molecules/Tabs.svelte', import.meta.url), 'utf8');
	const coarse = tabs.slice(tabs.indexOf('@media (pointer: coarse)'));
	assert.doesNotMatch(coarse.slice(0, coarse.indexOf('& .indicator')), /min-height: var\(--touch-target\)/);
	assert.match(coarse, /& \.tab::before {[^}]*inset-block: calc\(-1 \* var\(--sp-1\)\);/);
});
