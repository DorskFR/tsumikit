import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = (/** @type {string} */ name) => {
	const src = readFileSync(new URL(`../src/lib/components/molecules/${name}.svelte`, import.meta.url), 'utf8');
	return src.slice(src.indexOf('<style>'));
};

/** @param {string} source @param {RegExp} selector */
const rule = (source, selector) => {
	const m = new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`).exec(source);
	return m ? m[1] : '';
};

test('a sending ChatBubble keeps full text contrast and marks its state with a dashed edge', () => {
	const body = rule(css('ChatBubble'), /\.bubble\[data-state='sending'\]/);
	assert.match(body, /border-style:\s*dashed/);
	assert.doesNotMatch(body, /opacity/);
});

test('a resolved NotificationItem mutes its colour instead of fading its text with opacity', () => {
	const source = css('NotificationItem');
	assert.doesNotMatch(source, /\[data-resolved\][^{]*\{[^}]*opacity/);
	assert.match(rule(source, /\.notif\[data-resolved\] \.notif-head/), /color:\s*var\(--text-muted\)/);
});

test('ChatBubble role pills paint their text in --text over the role tint, never the bare role colour', () => {
	assert.doesNotMatch(css('ChatBubble'), /\.role-pill\)\s*\{[^}]*(?<![\w-])color:\s*var\(--role-/);
});
