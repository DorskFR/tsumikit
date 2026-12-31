import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '../..');
const DEMO = join(REPO, 'src/demo');
const ROUTES = join(REPO, 'src/routes');

export const FAMILIES = /** @type {string[]} */ (
	JSON.parse(
		(/FAMILIES = (\[[^\]]*\])/.exec(readFileSync(join(DEMO, 'framework/catalog.ts'), 'utf8'))?.[1] ?? '[]').replace(/'/g, '"')
	)
);

/** Route pages that show loading states on purpose. */
const SHOWCASE_ROUTES = new Set(['looks/+page.svelte']);

/** Route pages that cannot be a static page, with the reason. */
export const ROUTE_SKIPS = {
	'next/+page.svelte': 'redirects to the index on load',
	'(demo)/[family]/[id]/+page.svelte': 'a demo section page: every example it shows is an entry of its own'
};

/** The container the demo page shows each example in (src/demo/framework/Example.svelte). */
export const DEMO_PREVIEW = './views/DemoPreview.svelte';

/** @param {string} p */
const rel = (p) => relative(HERE, p).split('\\').join('/');

/** Every `src/demo/<family>/<Component>/<example>.svelte`, the files the demo registry globs. */
export function demoExamples() {
	return FAMILIES.flatMap((family) =>
		existsSync(join(DEMO, family))
			? readdirSync(join(DEMO, family))
					.filter((dir) => statSync(join(DEMO, family, dir)).isDirectory())
					.sort()
					.flatMap((dir) =>
						readdirSync(join(DEMO, family, dir))
							.filter((f) => f.endsWith('.svelte'))
							.sort()
							.map((f) => ({ family, dir, file: join(DEMO, family, dir, f), id: `${family}.${dir}.${f.replace(/\.svelte$/, '')}` }))
					)
			: []
	);
}

/** Every `+page.svelte` under `src/routes`. */
export function routePages() {
	/** @param {string} dir @returns {string[]} */
	const walk = (dir) =>
		readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
			d.isDirectory() ? walk(join(dir, d.name)) : d.name === '+page.svelte' ? [join(dir, d.name)] : []
		);
	return walk(ROUTES)
		.map((file) => ({ file, route: relative(ROUTES, file).split('\\').join('/') }))
		.sort((a, b) => (a.route < b.route ? -1 : 1));
}

/** @param {string} route */
const routeId = (route) =>
	`route.${route.replace(/\/?\+page\.svelte$/, '').replace(/[()[\]]/g, '').replace(/\//g, '.') || 'index'}`;

/** @type {import('../../gate/render.mjs').Entry[]} */
const fixtures = [
	{
		id: 'fixture.album',
		view: './views/AlbumGood.svelte',
		fixture: './fixtures/album.js',
		expect: [{ selector: 'h1', count: 1 }, { selector: '.tracks li', count: 3 }]
	},
	{
		id: 'fixture.dialog',
		view: './views/DialogOpen.svelte',
		props: { name: 'Road trip' },
		openDialogs: true,
		expect: ['dialog[open]', { selector: '[data-tsu="Button"]', count: 2 }]
	},
	{
		id: 'fixture.menu',
		view: './views/MenuOpen.svelte',
		openPopovers: true,
		expect: [{ selector: '.pop-panel[data-tsu-modal]:not([popover])', count: 1 }, { selector: '[role="menuitem"]', count: 3 }]
	},
	{
		id: 'fixture.menu-ticks',
		view: './views/MenuTicksOpen.svelte',
		openPopovers: true,
		expect: [{ selector: '[role="menuitemcheckbox"]', count: 4 }]
	}
];

/** @type {import('../../gate/render.mjs').Manifest} */
const manifest = {
	vite: '../../vite.config.ts',
	css: ['../../src/lib/styles/app.css'],
	baseTheme: 'dark',
	entries: [
		...fixtures,
		...routePages().map(({ file, route }) => ({
			id: routeId(route),
			view: rel(file),
			...(SHOWCASE_ROUTES.has(route) ? { state: 'showcase' } : {}),
			...(route in ROUTE_SKIPS ? { skip: ROUTE_SKIPS[/** @type {keyof typeof ROUTE_SKIPS} */ (route)] } : {})
		})),
		...demoExamples().map((e) => ({
			id: e.id,
			view: rel(e.file),
			wrapper: DEMO_PREVIEW,
			state: 'showcase',
			title: `${e.dir} · ${e.id.split('.').pop()}`
		}))
	]
};

export default manifest;
