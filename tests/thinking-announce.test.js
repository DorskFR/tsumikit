import assert from 'node:assert/strict';
import { dirname } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';

const HERE = dirname(fileURLToPath(import.meta.url));

const bundled = await esbuild.build({
	stdin: {
		contents: `import { render } from 'svelte/server';
import Thinking from '../src/lib/components/atoms/Thinking.svelte';
export { render, Thinking };`,
		resolveDir: HERE,
		loader: 'js'
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'node',
	conditions: ['svelte', 'import'],
	define: { 'import.meta.env.DEV': 'false' },
	alias: { $lib: `${HERE}/../src/lib` },
	plugins: [sveltePlugin({ compilerOptions: { generate: 'server', css: 'injected' } })]
});
const { render, Thinking } = await import(
	`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

/** @param {Record<string, unknown>} props */
const html = (props) => render(Thinking, { props }).body;

test('Thinking dots put the label as visually-hidden text inside the status region, not an aria-label', () => {
	const body = html({ label: 'Assistant is thinking' });
	const root = body.match(/<span[^>]*data-tsu="Thinking"[^>]*>/)?.[0];
	assert.ok(root, body);
	assert.match(root, /role="status"/);
	assert.doesNotMatch(root, /aria-label=/);
	assert.match(body, /<span class="sr-only[^"]*">Assistant is thinking<\/span>/);
	assert.match(body, /class="dots[^"]*" aria-hidden="true"/);
});

test('Thinking dots default label is announced as text', () => {
	assert.match(html({}), /<span class="sr-only[^"]*">Thinking<\/span>/);
});

test('Thinking sheen keeps its visible word as the status content', () => {
	const body = html({ variant: 'sheen', label: 'Working' });
	assert.doesNotMatch(body, /aria-label=/);
	assert.doesNotMatch(body, /sr-only/);
	assert.match(body, /<span class="text[^"]*">(<!--[^>]*-->)?Working(<!--[^>]*-->)?<\/span>/);
});
