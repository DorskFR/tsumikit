import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const HERE = fileURLToPath(new URL('./', import.meta.url));

/** @param {{ dev?: boolean, generate?: 'server' | 'client' }} [opts] */
async function bundle({ dev = false, generate = 'server' } = {}) {
	const server = generate === 'server';
	const out = await esbuild.build({
		...(server ? {} : { entryPoints: [join(HERE, 'mount.js')] }),
		stdin: server ? {
			contents: `import { render } from 'svelte/server';
import Page from './DetailPageFixture.svelte';
import Duplicate from './DuplicateFixture.svelte';
import Nested from './NestedFixture.svelte';
import { CASES, WIDTHS, headerWidth } from './cases.js';
globalThis.__ssr = { render, Page, Duplicate, Nested, CASES, WIDTHS, headerWidth };`,
			resolveDir: HERE,
			loader: 'js'
		} : undefined,
		bundle: true,
		write: false,
		format: 'iife',
		platform: server ? 'node' : 'browser',
		conditions: server ? ['svelte', 'node', 'import'] : ['svelte', 'browser', 'import'],
		define: { 'import.meta.env.DEV': String(dev) },
		plugins: [sveltePlugin({ cache: false, compilerOptions: { css: 'injected', generate } })]
	});
	return out.outputFiles[0].text;
}

/** @param {{ dev?: boolean }} [opts] */
export async function server(opts) {
	const ctx = vm.createContext({ console, URL, TextEncoder, TextDecoder, setTimeout, clearTimeout, queueMicrotask, Promise });
	ctx.globalThis = ctx;
	vm.runInContext(await bundle({ ...opts, generate: 'server' }), ctx);
	return ctx.__ssr;
}

export const client = () => bundle({ generate: 'client' });

export async function styles() {
	const parts = await Promise.all(
		['tokens', 'themes', 'reset', 'utilities'].map((f) => readFile(join(ROOT, 'src/lib/styles', `${f}.css`), 'utf8'))
	);
	return parts.join('\n');
}

/** A standalone static page: production CSS inlined, no scripts. */
export function page(/** @type {string} */ title, /** @type {string} */ head, /** @type {string} */ body, /** @type {string} */ css) {
	return `<!doctype html><html lang="en" data-theme="dark" data-mode="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${css}</style>${head}</head><body><main>${body}</main></body></html>`;
}

/** Every fixture case rendered to a static page. */
export async function staticPages(/** @type {Record<string, unknown>} */ props = {}) {
	const [{ render, Page, CASES }, css] = await Promise.all([server(), styles()]);
	return CASES.map((/** @type {{ name: string }} */ c) => {
		const out = render(Page, { props: { name: c.name, ...props } });
		return { name: c.name, html: page(c.name, out.head, out.body, css) };
	});
}
