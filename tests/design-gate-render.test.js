import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { parse, querySelectorAll } from '../gate/html.mjs';
import { checkMarkup, createRenderServer, renderSite, themeStyled } from '../gate/render.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-render-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

/** @param {string} name */
const out = (name) => join(TMP, name);

/** @param {string} dir @returns {string[]} */
const tree = (dir) =>
	readdirSync(dir)
		.flatMap((f) => (statSync(join(dir, f)).isDirectory() ? tree(join(dir, f)).map((g) => `${f}/${g}`) : [f]))
		.sort();

/** @param {import('../gate/render.mjs').RenderReport} report @param {string} entry */
const errorsOf = (report, entry) => report.errors.filter((e) => e.entry === entry).map((e) => e.message);

describe('render harness: a good manifest', () => {
	test('writes one page per entry x theme x viewport, with the CSS and font copied next to it', async () => {
		const report = await renderSite({ manifest: join(FIX, 'manifest-good.mjs'), out: out('good'), cache: false });
		assert.deepEqual(report.errors, []);
		assert.deepEqual(report.pages.phone.sort(), ['phone/album.dark.html', 'phone/album.light.html', 'phone/single.dark.html', 'phone/single.light.html']);
		assert.deepEqual(report.pages.desktop.sort(), ['desktop/album.dark.html', 'desktop/album.light.html']);
		const html = readFileSync(join(out('good'), 'desktop/album.dark.html'), 'utf8');
		assert.match(html, /<html lang="en" data-theme="dark" data-mode="dark">/);
		assert.doesNotMatch(html, /<!--\[/, 'svelte hydration markers are stripped');
		const doc = parse(html);
		for (const link of querySelectorAll(doc, 'link[rel="stylesheet"]')) {
			assert.ok(existsSync(join(out('good'), 'desktop', String(link.attrs.get('href')))), `${link.attrs.get('href')} is written`);
		}
		const img = querySelectorAll(doc, 'img')[0];
		assert.match(String(img.attrs.get('src')), /^assets\/[0-9a-f]{16}\.svg$/);
		const css = tree(join(out('good'), 'desktop/assets'))
			.filter((f) => f.endsWith('.css'))
			.map((f) => readFileSync(join(out('good'), 'desktop/assets', f), 'utf8'))
			.join('\n');
		const font = /url\("\.\/([0-9a-f]{16}\.woff2)"\)/.exec(css);
		assert.ok(font, 'the @font-face url points at a local copy');
		assert.ok(existsSync(join(out('good'), 'desktop/assets', font[1])));
		assert.match(css, /\.svelte-[a-z0-9]+/, 'component scoped CSS is collected');
		assert.deepEqual(
			report.entries.map((e) => [e.id, e.status]),
			[
				['album', 'rendered'],
				['single', 'rendered']
			]
		);
	});

	test('two runs from scratch write byte-identical files', async () => {
		await renderSite({ manifest: join(FIX, 'manifest-good.mjs'), out: out('again'), cache: false });
		const a = tree(out('good'));
		assert.deepEqual(a, tree(out('again')));
		for (const f of a) assert.ok(readFileSync(join(out('good'), f)).equals(readFileSync(join(out('again'), f))), `${f} differs`);
	});
});

describe('render harness: fails closed', () => {
	/** @type {import('../gate/render.mjs').RenderReport} */
	let bad;
	test('renders the bad manifest', async () => {
		bad = await renderSite({ manifest: join(FIX, 'manifest-bad.mjs'), out: out('bad'), cache: false });
		assert.ok(bad.errors.length > 0);
	});
	test('an empty render', () => assert.deepEqual(errorsOf(bad, 'empty'), ['empty render: the view produced no elements']));
	test('an image that resolves to no file', () => assert.deepEqual(errorsOf(bad, 'missing-asset'), ['/covers/missing.png does not resolve to a file']));
	test('a remote asset', () => assert.match(errorsOf(bad, 'remote-asset').join(), /remote URL https:\/\/example.com\/cover.png cannot be read offline/));
	test('a skeleton in a loaded state', () => assert.match(errorsOf(bad, 'busy').join(), /^busy in a loaded state: div\.skeleton/));
	test('the same skeleton in a loading state passes', () => assert.deepEqual(errorsOf(bad, 'busy-loading'), []));
	test('an expected selector that is absent', () => assert.deepEqual(errorsOf(bad, 'no-heading'), ['expected at least 1 "h2", found 0']));
	test('an expected count that does not match', () => assert.deepEqual(errorsOf(bad, 'wrong-count'), ['expected exactly 5 "li", found 3']));
	test('a view that throws', () => assert.match(errorsOf(bad, 'throws').join(), /^render threw: Cannot read properties of undefined/));
	test('failed entries write no page; skipped ones are reported with their reason', () => {
		assert.deepEqual(bad.pages.phone.sort(), ['phone/busy-loading.dark.html', 'phone/busy-loading.light.html']);
		assert.deepEqual(bad.entries.find((e) => e.id === 'later'), {
			id: 'later',
			status: 'skipped',
			state: 'loaded',
			themes: ['light', 'dark'],
			viewports: ['phone', 'desktop'],
			pages: [],
			reason: 'waiting on data'
		});
		assert.deepEqual(tree(join(out('bad'), 'phone')).filter((f) => f.endsWith('.html')), ['busy-loading.dark.html', 'busy-loading.light.html']);
	});

	test('a manifest with no entries', async () => {
		const r = await renderSite({ manifest: join(FIX, 'manifest-empty.mjs'), out: out('empty'), cache: false });
		assert.deepEqual(r.errors, [{ entry: '*', message: 'the manifest has no entries: nothing would be checked' }]);
	});
	test('an entry whose view file is missing', async () => {
		const r = await renderSite({ manifest: join(FIX, 'manifest-missing-view.mjs'), out: out('missing-view'), cache: false });
		assert.deepEqual(r.errors, [{ entry: 'gone', message: 'view ./views/Gone.svelte does not exist' }]);
	});
	test('a font url in the global CSS that resolves to no file', async () => {
		const r = await renderSite({ manifest: join(FIX, 'manifest-font.mjs'), out: out('font'), cache: false });
		assert.deepEqual(r.errors, [{ entry: '*', message: 'missing-font.css: url(./fonts/gone.woff2): ./fonts/gone.woff2 does not resolve to a file' }]);
		assert.equal(r.pages.phone.length + r.pages.desktop.length, 0);
	});
	test('a theme no CSS rule styles', async () => {
		const r = await renderSite({ manifest: join(FIX, 'manifest-theme.mjs'), out: out('theme'), cache: false });
		assert.deepEqual(errorsOf(r, 'album'), [
			'theme "sepia": no rule in the CSS matches [data-theme="sepia"]; the page would show the default theme (set "baseTheme" if that is the default)'
		]);
	});
});

describe('render harness: the mode the theme store sets', () => {
	/** @type {import('../gate/render.mjs').RenderReport} */
	let r;
	/** @param {string} theme */
	const chip = (theme) => {
		const dir = join(out('mode'), 'phone');
		const html = readFileSync(join(dir, `chip.${theme}.html`), 'utf8');
		const css = [...html.matchAll(/href="(assets\/[^"]+\.css)"/g)].map((m) => readFileSync(join(dir, m[1]), 'utf8')).join('\n');
		const { window } = new JSDOM(html.replace('</head>', `<style>${css}</style></head>`));
		const el = /** @type {Element} */ (window.document.querySelector('.chip'));
		return { mode: window.document.documentElement.getAttribute('data-mode'), color: window.getComputedStyle(el).color };
	};
	test('renders the mode manifest', async () => {
		r = await renderSite({ manifest: join(FIX, 'manifest-mode.mjs'), out: out('mode'), cache: false });
	});
	test('<html> carries data-mode from the kit registry, a theme.register() call the entry renders, or the manifest "modes"', () => {
		assert.deepEqual(errorsOf(r, 'chip'), []);
		assert.deepEqual(
			['light', 'dark', 'paper', 'linen'].map((t) => [t, chip(t).mode]),
			[
				['light', 'light'],
				['dark', 'dark'],
				['paper', 'light'],
				['linen', 'light']
			]
		);
	});
	test('a consumer rule keyed on [data-mode="light"] applies in the light pages only', () => {
		assert.equal(chip('light').color, 'rgb(20, 20, 20)');
		assert.equal(chip('paper').color, 'rgb(20, 20, 20)');
		assert.equal(chip('dark').color, 'rgb(200, 200, 200)');
	});
	test('a theme with no known mode fails when the CSS keys rules on [data-mode]', () => {
		assert.deepEqual(errorsOf(r, 'unknown'), [
			'theme "mystery": the CSS keys rules on [data-mode] but the theme has no known mode; register it with theme.register() in a module the entry renders, or set "modes" in the manifest'
		]);
	});
	test('a theme with no known mode renders without data-mode when no rule keys on it', async () => {
		const r2 = await renderSite({ manifest: join(FIX, 'manifest-theme.mjs'), out: out('theme-nomode'), cache: false });
		assert.ok(!r2.errors.some((e) => /data-mode/.test(e.message)));
	});
	test('"modes" names light or dark only', async () => {
		const dir = mkdtempSync(join(TMP, 'modes-'));
		const file = join(dir, 'manifest.mjs');
		writeFileSync(file, `export default { modes: { paper: 'dim' }, entries: [{ id: 'a', view: '${join(FIX, 'views/ModeChip.svelte')}' }] };\n`);
		const bad = await renderSite({ manifest: file, out: join(dir, 'out'), cache: false });
		assert.deepEqual(bad.errors, [{ entry: '*', message: '"modes" gives theme "paper" the mode "dim" (light or dark)' }]);
	});
});

describe('render harness: cache', () => {
	test('unchanged inputs render nothing; a changed fixture re-renders only its entry; changed CSS re-renders all', async () => {
		const app = join(TMP, 'app');
		cpSync(FIX, app, { recursive: true });
		writeFileSync(join(app, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
		const manifest = join(app, 'manifest-good.mjs');
		const first = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual([first.rendered, first.cached], [2, 0]);
		const before = Object.fromEntries(
			tree(join(app, 'out'))
				.filter((f) => /^(phone|desktop)\//.test(f))
				.map((f) => [f, readFileSync(join(app, 'out', f))])
		);

		const second = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual([second.rendered, second.cached], [0, 2]);
		for (const [f, data] of Object.entries(before)) assert.ok(readFileSync(join(app, 'out', f)).equals(data), `${f} changed on a cached run`);

		writeFileSync(join(app, 'fixtures-single.js'), "export default () => ({ title: 'Single', tracks: ['Only', 'Bonus'] });\n");
		const third = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual(
			third.entries.map((e) => [e.id, e.status]),
			[
				['album', 'cached'],
				['single', 'rendered']
			]
		);
		assert.match(readFileSync(join(app, 'out/phone/single.light.html'), 'utf8'), /<li>Bonus<\/li>/);

		writeFileSync(join(app, 'app.css'), ':root { color: #222; }\n[data-theme="dark"] { color: #eee; }\n');
		const fourth = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual([fourth.rendered, fourth.cached], [2, 0]);
		assert.ok(relative(app, fourth.out) === 'out');
	});
});

describe('render harness: isolation from the working tree', () => {
	test('the render server watches no file, even under a config whose plugins turn watching on', async () => {
		const cacheDir = mkdtempSync(join(tmpdir(), 'tsu-render-watch-'));
		const server = await createRenderServer(REPO, join(REPO, 'vite.config.ts'), cacheDir);
		try {
			assert.equal(server.config.server.watch, null);
		} finally {
			await server.close();
			rmSync(cacheDir, { recursive: true, force: true });
		}
	});

	test('a file changed during a run is recorded with the content the pages were built from, so the next run re-renders', async () => {
		const app = join(TMP, 'app-midrun');
		cpSync(FIX, app, { recursive: true });
		writeFileSync(join(app, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
		writeFileSync(join(app, 'shared.css'), '.styled { color: #123456; }\n');
		writeFileSync(join(app, 'views/Styled.svelte'), "<script>\n\timport '../shared.css';\n</script>\n\n<p class=\"styled\">Styled</p>\n");
		writeFileSync(join(app, 'touch.js'), `import { writeFileSync } from 'node:fs';\nexport default () => {\n\twriteFileSync(${JSON.stringify(join(app, 'shared.css'))}, '.styled { color: #654321; }\\n');\n\treturn {};\n};\n`);
		writeFileSync(
			join(app, 'manifest-midrun.mjs'),
			`export default { vite: './vite.config.mjs', baseTheme: 'light', css: ['./app.css'], themes: ['light'], entries: [{ id: 'a', view: './views/Styled.svelte', viewports: ['phone'] }, { id: 'b', view: './views/Styled.svelte', fixture: './touch.js', viewports: ['phone'] }] };\n`
		);
		const manifest = join(app, 'manifest-midrun.mjs');
		const first = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual(first.errors, []);
		assert.equal(first.rendered, 2);
		const second = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual(
			second.entries.map((e) => [e.id, e.status]),
			[
				['a', 'rendered'],
				['b', 'rendered']
			],
			'both pages were built from the old shared.css'
		);
	});
});

describe('render harness: entry filter and wrapper', () => {
	test('"only" renders the selected entries and keeps the other entries\' pages and cache', async () => {
		const app = join(TMP, 'app-only');
		cpSync(FIX, app, { recursive: true });
		writeFileSync(join(app, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
		const manifest = join(app, 'manifest-good.mjs');
		await renderSite({ manifest, out: join(app, 'out') });
		const pages = tree(join(app, 'out')).filter((f) => f.endsWith('.html'));
		const subset = await renderSite({ manifest, out: join(app, 'out'), only: (id) => id === 'single' });
		assert.deepEqual(
			subset.entries.map((e) => [e.id, e.status]),
			[['single', 'cached']]
		);
		assert.deepEqual([...subset.pages.phone, ...subset.pages.desktop].sort(), ['phone/single.dark.html', 'phone/single.light.html']);
		assert.deepEqual(tree(join(app, 'out')).filter((f) => f.endsWith('.html')), pages, 'album pages kept');
		const full = await renderSite({ manifest, out: join(app, 'out') });
		assert.deepEqual([full.rendered, full.cached], [0, 2], 'the album cache entry survived the filtered run');
		const none = await renderSite({ manifest, out: join(app, 'out'), only: () => false });
		assert.match(none.errors.map((e) => e.message).join(), /no manifest entry matches/);
	});

	test('a wrapper renders the view inside it, with the view module exports and the entry props', async () => {
		const app = join(TMP, 'app-wrapper');
		cpSync(FIX, app, { recursive: true });
		writeFileSync(join(app, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
		writeFileSync(join(app, 'views/Meta.svelte'), "<script module>\n\texport const meta = { layout: 'stack' };\n</script>\n\n<script>\n\tlet { word } = $props();\n</script>\n\n<p>{word}</p>\n");
		writeFileSync(
			join(app, 'views/Frame.svelte'),
			'<script>\n\tlet { view: View, exports, props } = $props();\n</script>\n\n<div class="frame frame--{exports.meta.layout}"><View {...props} /></div>\n\n<style>\n\t.frame {\n\t\tdisplay: grid;\n\t}\n</style>\n'
		);
		writeFileSync(
			join(app, 'manifest-wrapper.mjs'),
			"export default { vite: './vite.config.mjs', baseTheme: 'light', css: ['./app.css'], themes: ['light'], entries: [{ id: 'w', view: './views/Meta.svelte', wrapper: './views/Frame.svelte', props: { word: 'Hello' }, viewports: ['phone'] }, { id: 'missing', view: './views/Meta.svelte', wrapper: './views/Nope.svelte' }] };\n"
		);
		const bad = await renderSite({ manifest: join(app, 'manifest-wrapper.mjs'), out: join(app, 'out'), cache: false });
		assert.match(errorsOf(bad, 'missing').join(), /wrapper \.\/views\/Nope\.svelte does not exist/);
		writeFileSync(join(app, 'manifest-wrapper.mjs'), readFileSync(join(app, 'manifest-wrapper.mjs'), 'utf8').replace(/, \{ id: 'missing'[^}]*\}/, ''));
		const r = await renderSite({ manifest: join(app, 'manifest-wrapper.mjs'), out: join(app, 'out'), cache: false });
		assert.deepEqual(r.errors, []);
		const html = readFileSync(join(app, 'out/phone/w.light.html'), 'utf8');
		assert.match(html, /<div class="frame frame--stack[^"]*"><p>Hello<\/p><\/div>/);
		const css = (html.match(/assets\/[0-9a-f]{16}\.css/g) ?? []).map((a) => readFileSync(join(app, 'out/phone', a), 'utf8')).join('\n');
		assert.match(css, /\.frame\.svelte-[a-z0-9]+\s*\{\s*display: grid/);
	});
});

describe('render harness: vite cache', () => {
	test('a run leaves the project vite cache alone, so a parallel dev server cannot invalidate its pre-bundles', async () => {
		const app = mkdtempSync(join(tmpdir(), 'tsu-render-cache-'));
		try {
			cpSync(FIX, app, { recursive: true });
			writeFileSync(join(app, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
			writeFileSync(join(app, 'package.json'), '{ "name": "app", "private": true, "type": "module" }\n');
			mkdirSync(join(app, 'node_modules/@sveltejs'), { recursive: true });
			for (const pkg of ['svelte', 'vite', '@sveltejs/vite-plugin-svelte']) symlinkSync(join(REPO, 'node_modules', pkg), join(app, 'node_modules', pkg));
			const r = await renderSite({ manifest: join(app, 'manifest-good.mjs'), out: join(app, 'out'), cache: false });
			assert.deepEqual(r.errors, []);
			assert.equal(existsSync(join(app, 'node_modules/.vite')), false);
		} finally {
			rmSync(app, { recursive: true, force: true });
		}
	});
});

describe('markup checks', () => {
	test('busy markers: aria-busy, progressbar without a value, kit Spinner and Skeleton', () => {
		const busy = ['[aria-busy="true"]', '[role="progressbar"]:not([aria-valuenow])', '[data-tsu="Spinner"]'];
		const entry = { id: 'x', view: 'x' };
		assert.deepEqual(checkMarkup('<p>ok</p><div role="progressbar" aria-valuenow="3"></div>', entry, busy), []);
		assert.equal(checkMarkup('<p>ok</p><div role="progressbar"></div>', entry, busy).length, 1);
		assert.equal(checkMarkup('<p>ok</p><svg data-tsu="Spinner"></svg>', entry, busy).length, 1);
		assert.equal(checkMarkup('<p>ok</p><svg data-tsu="Spinner"></svg>', { ...entry, state: 'loading' }, busy).length, 0);
	});
	test('one menu has one column for icons and one for ticks', () => {
		const icon = '<svg><path d="M1 1"></path></svg>';
		const tick = '<span><svg><path d="M20 6 9 17l-5-5"></path></svg></span>';
		const menu = (/** @type {string[]} */ ...rows) =>
			checkMarkup(`<div role="menu" aria-label="Sections">${rows.map((r) => `<button role="menuitemcheckbox">${r}</button>`).join('')}</div>`, { id: 'x', view: 'x' }, []);
		const mixed = menu(`${icon}<span>Unread</span>${tick}`, `${tick}<span>Anyone</span>`);
		assert.equal(mixed.length, 1, mixed.join('\n'));
		assert.match(mixed[0], /menu "Sections": the tick of "Anyone" stands before its label/);
		const ragged = menu(`${icon}<span>Unread</span>`, '<span>Anyone</span>');
		assert.equal(ragged.length, 1);
		assert.match(ragged[0], /"Anyone" has no icon column/);
		assert.deepEqual(menu(`${icon}<span>Unread</span>${tick}`, `<span></span><span>Anyone</span>${tick}`), []);
		assert.equal(menu(`${tick}<span>Newest</span>`, `${tick}<span>Oldest</span>`).length, 1, 'also without icons');
		assert.deepEqual(menu(`<span>Newest</span>${tick}`, `<span>Oldest</span>${tick}`), []);
	});
	test('an element with no text and no media is an empty render', () => {
		assert.deepEqual(checkMarkup('<div><span> </span></div>', { id: 'x', view: 'x' }, []), ['empty render: the view produced no text and no media']);
		assert.deepEqual(checkMarkup('<div><img alt="" src="a.png"></div>', { id: 'x', view: 'x' }, []), []);
	});
	test('selectors: descendant, child, attribute operators, :not, lists', () => {
		const doc = parse('<main><ul class="a b"><li data-x="one two">1</li><li>2</li></ul><p><li>3</li></p></main>');
		assert.equal(querySelectorAll(doc, 'main li').length, 3);
		assert.equal(querySelectorAll(doc, 'ul > li').length, 2);
		assert.equal(querySelectorAll(doc, 'ul.a.b > li[data-x~="two"]').length, 1);
		assert.equal(querySelectorAll(doc, 'li:not([data-x])').length, 2);
		assert.equal(querySelectorAll(doc, 'ul, p').length, 2);
	});
	test('theme selectors are found in either quote style', () => {
		assert.ok(themeStyled(`[data-theme='dark'] { }`, 'data-theme', 'dark'));
		assert.ok(themeStyled('[data-theme=dark]{}', 'data-theme', 'dark'));
		assert.ok(!themeStyled('[data-theme="darker"]{}', 'data-theme', 'dark'));
		assert.ok(themeStyled('.dark .x{}', 'class', 'dark'));
	});
});
