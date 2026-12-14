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
import Fieldset from '../src/lib/components/molecules/Fieldset.svelte';
import RadioGroup from '../src/lib/components/molecules/RadioGroup.svelte';
export { render, Fieldset, RadioGroup };`,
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
});
const { render, Fieldset, RadioGroup } = await import(
	`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

test('a disabled Fieldset is a natively disabled fieldset, an enabled one is not', () => {
	const off = render(Fieldset, { props: { legend: 'Notifications', disabled: true } }).body;
	assert.match(off, /<fieldset[^>]*\sdisabled(=""|\s|>)/, off);
	const on = render(Fieldset, { props: { legend: 'Notifications' } }).body;
	assert.doesNotMatch(on, /<fieldset[^>]*\sdisabled/, on);
});

test('a disabled RadioGroup option marks its label aria-disabled in every layout', () => {
	const options = [
		{ value: 'a', label: 'Auto' },
		{ value: 'b', label: 'Manual', description: 'Pick by hand', disabled: true }
	];
	for (const variant of [undefined, 'rows', 'swatch']) {
		const body = render(RadioGroup, { props: { label: 'Mode', options, value: 'a', ...(variant ? { variant } : {}) } }).body;
		assert.equal(body.match(/aria-disabled="true"/g)?.length, 1, `${variant}: ${body}`);
	}
});
