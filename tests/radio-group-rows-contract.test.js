import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const src = await readFile(
	new URL('../src/lib/components/molecules/RadioGroup.svelte', import.meta.url),
	'utf8'
);

test('RadioGroup exposes a rows variant and typed action/below snippets', () => {
	assert.match(src, /variant\?: 'list' \| 'rows'/);
	assert.match(src, /action\?: Snippet<\[RadioOption\]>/);
	assert.match(src, /below\?: Snippet<\[RadioOption\]>/);
	assert.match(src, /data-variant={variant}/);
});

test('option shape gains description and note', () => {
	assert.match(src, /description\?: string/);
	assert.match(src, /note\?: string/);
	assert.match(src, /{#if o\.note}<span class="note" id={noteId\(o\)}>{o\.note}<\/span>{\/if}/);
	assert.match(src, /{#if o\.description}<span class="description" id={descId\(o\)}>{o\.description}<\/span>{\/if}/);
	assert.match(src, /\.note\s*{[^}]*color: var\(--text-muted\);/s);
});

test('rows: bordered row, selected row uses --accent-dim border and --surface-fill', () => {
	assert.match(src, /class="row" class:selected={o\.value === value}/);
	assert.match(src, /\.row\s*{[^}]*border: var\(--edge-width\) solid var\(--surface-edge\);[^}]*border-radius: var\(--r-md\);/s);
	assert.match(src, /\.row\s*{[^}]*padding: var\(--sp-2\) var\(--sp-3\);/s);
	assert.match(src, /\.row\.selected\s*{[^}]*border-color: var\(--accent-dim\);[^}]*background: var\(--surface-fill\);/s);
});

test('rows: action renders outside the label so clicking it never toggles the radio', () => {
	const row = src.slice(src.indexOf('<div class="row"'), src.indexOf('{#if below}'));
	const labelEnd = row.indexOf('</label>');
	const actionAt = row.indexOf('{@render action(o)}');
	assert.ok(labelEnd > 0 && actionAt > labelEnd);
	assert.match(row, /<label class="radio"[^>]*>[\s\S]*<input\s+type="radio"/);
	assert.match(src, /\.action\s*{[^}]*margin-left: auto;/s);
});

test('rows: below snippet renders under its own option row only', () => {
	assert.match(src, /<div class="row-wrap">[\s\S]*<\/div>\s*{#if below}<div class="below">{@render below\(o\)}<\/div>{\/if}\s*<\/div>/);
	assert.match(src, /\.below:empty\s*{[^}]*display: none;/s);
});

test('rows never exceed their column: wrapper is a block, row fills it, text column can shrink', () => {
	assert.match(src, /\.row-wrap\s*{\s*min-width: 0;\s*}/s);
	assert.match(src, /\.row\s*{\s*width: 100%;\s*display: flex;[^}]*min-width: 0;/s);
	assert.match(src, /\.row \.texts\s*{[^}]*min-width: 0;/s);
});
