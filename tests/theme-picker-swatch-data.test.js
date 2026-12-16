import assert from 'node:assert/strict';
import { dirname } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import { allowData } from '../gate/data-allowance.mjs';
import { parse, querySelectorAll } from '../gate/html.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const server = await import(
	`data:text/javascript;base64,${Buffer.from(
		(
			await esbuild.build({
				stdin: {
					contents: `import { render } from 'svelte/server';\nimport ThemePicker from '../src/lib/components/molecules/ThemePicker.svelte';\nexport { render, ThemePicker };`,
					resolveDir: HERE,
					loader: 'js'
				},
				bundle: true,
				write: false,
				format: 'esm',
				platform: 'node',
				conditions: ['svelte', 'import'],
				define: { 'import.meta.env.DEV': 'false' },
				plugins: [sveltePlugin({ compilerOptions: { generate: 'server', css: 'injected' } })]
			})
		).outputFiles[0].text
	).toString('base64')}`
);

const html = server.render(server.ThemePicker, { props: {} }).body;

test('the trigger swatch quadrants paint their colour inline and mark it as consumer data', () => {
	const quadrants = querySelectorAll(parse(html), '[data-tsu="ThemePicker"] .swatch i.q');
	assert.deepEqual(
		quadrants.map((q) => [q.attrs.get('data-tsu-data'), q.attrs.get('style')]),
		['bg', 'surface', 'text', 'accent'].map((k) => ['color', `background: var(--c-${k});`])
	);
});

test('the gate reads the trigger swatch as data: no misuse, its colours become the accent token', () => {
	const r = allowData(html);
	assert.deepEqual(r.misuse, []);
	const trigger = querySelectorAll(parse(r.html), '[data-tsu="ThemePicker"] .swatch i.q');
	assert.equal(trigger.length, 4);
	for (const q of trigger) assert.equal(q.attrs.get('style'), 'background: var(--accent)');
});
