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
import Progress from '../src/lib/components/atoms/Progress.svelte';
export { render, Progress };`,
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
const { render, Progress } = await import(
	`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

/** @param {Record<string, unknown>} props */
const html = (props) => render(Progress, { props }).body;

test('Progress with max=0 renders an empty bar and finite marker positions', () => {
	for (const value of [0, 3]) {
		const body = html({ value, max: 0, markers: [{ at: 0 }, { at: 5 }], toneAt: { warn: 50, danger: 90 } });
		assert.doesNotMatch(body, /NaN|Infinity/, body);
		assert.match(body, /translate: -100% 0/, body);
		assert.equal(body.match(/left: 0%/g)?.length, 2, body);
		assert.match(body, /tone-accent/, body);
	}
});

test('Progress with a positive max still scales value and markers', () => {
	const body = html({ value: 25, max: 50, markers: [{ at: 10 }] });
	assert.match(body, /translate: -50% 0/);
	assert.match(body, /left: 20%/);
});
