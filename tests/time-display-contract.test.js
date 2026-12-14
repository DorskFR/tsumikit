import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { rule } from './helpers.mjs';

const src = await readFile(new URL('../src/lib/components/atoms/TimeDisplay.svelte', import.meta.url), 'utf8');
const css = src.slice(src.indexOf('<style>'));

test('the readout is one inline line of text, not a row of flex items', () => {
	assert.equal(rule(css, '.td').display, 'inline-block');
	assert.equal(rule(css, '.td')['white-space'], 'nowrap');
});

test('the toggle button keeps the size prop font size', () => {
	const button = rule(css, '.td--button');
	assert.equal(button.font, undefined, 'a font shorthand would reset the size');
	assert.equal(button['font-size'], undefined);
	assert.equal(rule(css, '.td--md')['font-size'], 'var(--fs-base)');
});
