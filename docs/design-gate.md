# Design gate (`tsumikit-check`, `tsumikit-render`)

[Back to guardrails](guardrails.md)

One command for `npm run lint` that checks the source and the rendered layout, without a browser, server, network or database:

1. `tsumikit-lint` on your source;
2. `tsumikit-render`: your views rendered to static pages with Svelte's server renderer, through your own Vite config;
3. `cssdiff layout` on those pages: phone pages with `--device mobile`, desktop pages across a width sweep;
4. `cssdiff tokens` on all of them.

Every stage reports, even when another fails. A stage that cannot run is `blocked`, never passed. Any finding, error or blocked stage exits 1.

It needs [cssdiff](https://github.com/DorskFR/cssdiff) 0.14.0 or newer, found through `CSSDIFF_BIN` or else `PATH`. A missing or older binary fails the run and prints the install steps.

Static markup proves layout, contrast and tokens for the states you render. It proves nothing about runtime behaviour (playback, real loading times, transitions): keep those in browser QA (`tsumikit-floor`).

## Setup

```sh
npm i -D vite svelte          # already there in a Vite + Svelte app
```

```js
// tsumikit.check.config.mjs, next to package.json
export default {
	manifest: 'design/manifest.mjs',
	out: '.tsumikit/render',            // gitignore it
	themes: ['light', 'dark'],
	widths: '320..1440:8',              // desktop sweep, cssdiff --widths
	lint: { paths: ['src'] },           // or false
	timeout: 300,                       // seconds per stage
	cssdiff: {
		config: 'design/cssdiff.json',  // --config: layout constraints
		baseline: {                     // --baseline: fail only on new or worse findings
			phone: 'design/layout-phone.baseline.json',
			desktop: 'design/layout-desktop.baseline.json',
			tokens: 'design/tokens.baseline.json'
		},
		requireContrastCoverage: 100,   // --require-contrast-coverage
		stress: ['text-spacing'],       // --stress, both layout runs
		failOn: [],                     // --fail-on
		fontDirs: [],                   // --font-dir
		scale: 'site'                   // tokens --scale: 'site', a JSON file, or false to only list
	}
};
```

Paths are relative to the config file. Every `cssdiff` key is optional.

```json
{ "scripts": { "lint": "biome check . && tsumikit-check" } }
```

Pre-push hook:

```sh
#!/bin/sh
# .githooks/pre-push
npx tsumikit-check
```

## Output

```console
$ npx tsumikit-check
tsumikit-check: manifest design/manifest.mjs, themes light,dark, widths 320..1440:8
ok      lint           no problems in 41 files  (0.4s)
ok      cssdiff        0.14.0 at /home/me/.local/bin/cssdiff  (0.0s)
ok      render         12 rendered, 0 unchanged; 48 pages  (3.1s)
FAIL    layout:phone   2 errors, 0 warnings on 24 pages  (1.2s)
        row-mismatch     phone/album.dark.html html > body > main > … > button.btn-box-lg[2]  height differs from …  390–844px
        clipped          phone/album.dark.html html > body > main > … > li.nowrap  cut off by …  390–844px
ok      layout:desktop 24 pages, 3 warnings  (2.4s)
ok      tokens         48 pages, 0 near-duplicates  (0.9s)
design gate failed: layout:phone fail in 4.6s
```

`--json` prints one report instead: the effective config and, per stage, `status`, `summary`, `findings` (rule, severity, file:line or page, entry, theme, viewport, element, widths) and cssdiff's per-page `coverage` when it reports one.

## Manifest

The manifest lists what to render. Tsumikit ships the runner; the entries are yours.

```js
// design/manifest.mjs
export default {
	vite: '../vite.config.ts',               // your Vite config; its directory is the Vite root
	css: ['../src/app.css'],                 // global CSS, in the order the app loads it
	themeAttribute: 'data-theme',            // set on <html>; 'class' adds a class instead
	baseTheme: 'dark',                       // the theme your CSS applies with no attribute, if any
	lang: 'en',
	head: '',                                // extra markup for every <head>
	busy: ['.my-loader'],                    // extra loading markers, on top of the built-in ones
	entries: [
		{
			id: 'album',
			view: '../src/routes/album/[id]/AlbumView.svelte',
			fixture: './fixtures/album.js',
			viewports: ['phone', 'desktop'], // default: both
			themes: ['light', 'dark'],       // default: the config's themes
			state: 'loaded',                 // default
			expect: ['h1', { selector: '[data-track]', count: 12 }],
			title: 'Album'
		},
		{ id: 'album-loading', view: '…/AlbumView.svelte', fixture: './fixtures/album-loading.js', state: 'loading' },
		{ id: 'share-dialog', view: './views/ShareDialog.svelte', props: { open: true }, openDialogs: true },
		{ id: 'search', view: '…', skip: 'needs a results fixture' }
	]
};
```

The manifest may also be a JSON file, or export a bare array of entries. Paths are relative to the manifest.

| Entry key | Meaning |
| --- | --- |
| `id` | letters, digits, `.`, `_`, `-`; names the pages `<viewport>/<id>.<theme>.html` |
| `view` | a Svelte component: a view, a page component, a fixture wrapper |
| `fixture` | a module whose default export is the props, or a function `({ id, state }) => props` (may be async); a named `context` export (object or `Map`) is passed as Svelte context |
| `props`, `context` | inline props and context, applied over the fixture's |
| `state` | `loaded` (default) fails on any spinner, skeleton or `aria-busy`; any other value (`loading`, `showcase`…) allows them |
| `expect` | selectors that must match: a string means at least one; `{ selector, count }`, `{ selector, min, max }` |
| `openDialogs` | adds `open` to every `<dialog>`, as `showModal()` would; dialogs are closed in server output |
| `now` | the clock the render sees (default `2026-01-01T00:00:00.000Z`) |
| `skip` | a reason; the entry is reported as skipped |

Selectors support type, `*`, `#id`, `.class`, `[attr]`, `[attr=v]` (`~=`, `^=`, `$=`, `*=`, `|=`), `:not(…)`, descendant and `>` combinators, and lists.

### Fixture contract

A fixture gives the view everything it would get at runtime: props (a page component's `data`), context, and stores the view reads. The render runs with a fixed clock (`now`) and a `Math.random` seeded by the entry id, so ids and dates are the same on every run.

### Routes that read `$app/state` or load data

Render the page component with its load result as a prop: `view: '../src/routes/album/[id]/+page.svelte'`, `props: { data: albumFixture }`. A view that reads `$app/state` directly has nothing to read outside a request: move the read to the page and pass the value down, or render the child view the page renders.

Apps with `ssr = false` work: the harness renders the view components directly, not routes through SvelteKit.

## What fails the render

| Check | Message |
| --- | --- |
| No entries, or every entry skipped | `the manifest has no entries`, `no entry rendered` |
| A missing view or fixture file | `view … does not exist` |
| The view throws | `render threw: …` |
| No element, or no text and no media | `empty render: …` |
| An `img`, `source`, `video`, `link`, `use`… or CSS `url()` that resolves to no local file | `… does not resolve to a file` |
| A remote URL | `remote URL … cannot be read offline` |
| A CSS import Vite left in place | `@import … was not inlined by Vite` |
| A spinner, skeleton, `aria-busy="true"` or value-less `progressbar` in a `loaded` entry | `busy in a loaded state: …` |
| An `expect` selector matched too few or too many times | `expected exactly 3 "li", found 1` |
| A theme no rule in the CSS selects (other than `baseTheme`) | `theme "x": no rule in the CSS matches [data-theme="x"]` |

A failed entry writes no page, so cssdiff never checks stale output.

## Output directory

```
.tsumikit/render/
  phone/<id>.<theme>.html     phone/assets/<hash>.css|.woff2|…
  desktop/<id>.<theme>.html   desktop/assets/…
  report.json                 every entry: rendered, unchanged, skipped (with the reason) or failed
  cache.json
```

Each page links the global CSS and the scoped CSS of every component its view imports (collected from Vite's module graph, as SvelteKit does), with fonts and images copied under content-hashed names. Same inputs give byte-identical files.

An entry is rendered again only when one of its inputs changed: the entry itself, any module its view or fixture imports, the global CSS and the files it references, the Vite config, or the Svelte, Vite, Node or harness versions. When nothing changed, Vite is not started.

`tsumikit-render --manifest design/manifest.mjs` runs the render alone (`--out`, `--theme`, `--no-cache`, `--json`).

## On Tsumikit itself

```sh
npm run check:design
```

It renders `tests/design-gate/manifest.mjs` (an album page, an open dialog, and the Field, DataTable and Callout demos) into `tmp/design-gate`.
