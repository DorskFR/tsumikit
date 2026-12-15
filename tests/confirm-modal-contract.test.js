import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(
	new URL('../src/lib/components/molecules/ConfirmModal.svelte', import.meta.url),
	'utf8'
);
const button = await readFile(
	new URL('../src/lib/components/atoms/Button.svelte', import.meta.url),
	'utf8'
);
const index = await readFile(new URL('../src/lib/index.ts', import.meta.url), 'utf8');

test('ConfirmModal prop surface', () => {
	assert.match(source, /open = \$bindable\(false\)/);
	assert.match(source, /title: string;/);
	assert.match(source, /message\?: string;/);
	assert.match(source, /children\?: Snippet;/);
	assert.match(source, /confirmLabel = kitLabel\('confirm'\)/);
	assert.match(source, /cancelLabel = kitLabel\('cancel'\)/);
	assert.match(source, /tone = 'primary'/);
	assert.match(source, /tone\?: Tone \| 'primary';/);
	assert.match(source, /busy\?: boolean;/);
	assert.match(source, /onconfirm: \(\) => void \| Promise<void>;/);
	assert.match(source, /oncancel\?: \(\) => void;/);
	assert.match(source, /data-tsu="ConfirmModal"/);
});

test('ConfirmModal drives Modal open/tone/busy and maps tone onto the confirm Button', () => {
	assert.match(source, /<Modal\s+bind:open\s+{title}\s+tone={modalTone}\s+busy={working}/s);
	assert.match(source, /const working = \$derived\(busy \|\| pending\);/);
	assert.match(source, /variant="primary"/);
	assert.match(source, /tone={t === 'warn' \|\| t === 'ok' \|\| t === 'info' \|\| t === 'danger' \? t : 'none'}/);
	assert.match(source, /loading={working}/);
	assert.match(source, /<Button onclick={cancel} disabled={working}>{cancelLabel}<\/Button>/);
});

test('ConfirmModal waits for an async onconfirm, closes only on success and surfaces rejections', () => {
	assert.match(source, /if \(result instanceof Promise\) {\s*pending = true;\s*await result;\s*}\s*open = false;/s);
	assert.match(source, /catch \(e\) {\s*error = e instanceof Error \? e\.message : String\(e\);/s);
	assert.match(source, /finally {\s*pending = false;/s);
	assert.match(source, /{#if error}\s*<Text variant="caption" tone="danger" role="alert"/s);
	assert.match(source, /function cancel\(\) {\s*if \(working\) return;\s*open = false;\s*oncancel\?\.\(\);/s);
});

test('Button accepts tone="danger" as an alias of variant="danger"', () => {
	assert.match(button, /class:btn-danger={variant === 'danger' \|\| \(t === 'danger' && variant === 'default'\)}/);
	assert.match(button, /class:btn-tone-danger={t === 'danger'}/);
});

test('ConfirmModal is exported', () => {
	assert.match(index, /export { default as ConfirmModal } from '\.\/components\/molecules\/ConfirmModal\.svelte';/);
});

test('a danger primary Button is filled with --danger and inked with --text-on-danger, at rest and on hover', async () => {
	const tokens = await readFile(new URL('../src/lib/styles/tokens.css', import.meta.url), 'utf8');
	assert.match(tokens, /--text-on-danger: var\(--bg\);/);
	assert.match(button, /\.btn-primary\.btn-tone-danger {\s*background: var\(--danger\);\s*border-color: var\(--danger\);\s*color: var\(--text-on-danger\);/);
	assert.match(button, /\.btn-primary\.btn-tone-danger:hover:not\(:disabled, \[aria-disabled='true'\]\) {\s*background: color-mix\(in oklab, var\(--danger\) 88%, oklch\(from var\(--text-on-danger\) [^;]*\);\s*border-color: var\(--danger\);/);
	assert.doesNotMatch(button, /color-mix\(in srgb, var\(--danger\) 35%, var\(--accent\)\)/);
});
