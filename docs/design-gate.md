# Design gate (`tsumikit-check`, `tsumikit-render`)

[Back to guardrails](guardrails.md)

One command for `npm run lint` that checks the source and the rendered layout, without a browser, server, network or database:

1. `tsumikit-lint` on your source;
2. `tsumikit-render`: your views rendered to static pages with Svelte's server renderer, through your own Vite config;
3. `cssdiff layout` on those pages: phone pages with `--device mobile`, desktop pages at every kit breakpoint and the pixel on each side (an entry may set its own `widths`);
4. `cssdiff tokens` on all of them, from the values the desktop `layout` run records (`--tokens-out`): no second page load.

Every stage reports, even when another fails. A stage that cannot run is `blocked`, never passed. Any finding, error or blocked stage exits 1.

It needs [cssdiff](https://github.com/DorskFR/cssdiff) 0.24.0 or newer, found through `CSSDIFF_BIN` or else `PATH`. A missing or older binary fails the run and prints the install steps.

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
	widths: 'breakpoints',              // default; 'full' = 320..1440:8; or a list / range: '360,1200', '320..1440:16'
	baseline: 'design/check-baseline.json', // optional: known findings, see Baseline
	lint: { paths: ['src'], config: 'tsumikit-lint.config.json' }, // or false; `rules` (--rule) and `disable` (--disable) narrow it
	timeout: 300,                       // seconds per stage; a cssdiff call gets 50 ms more per page and width
	cssdiff: {
		config: 'design/constraints.json', // your constraints, merged with the kit's
		defaults: true,                 // false: only your constraints
		allowShowcase: false,           // true: action-rows ignores [data-floor-showcase] regions, as tsumikit-floor's allowShowcase
		requireContrastCoverage: 100,   // --require-contrast-coverage
		maxSkippedShare: 5,             // % of a page's text blocks cssdiff may skip (default 5)
		stress: ['text-spacing'],       // --stress, both layout runs
		failOn: [],                     // --fail-on
		fontDirs: [],                   // --font-dir
		scale: 'site',                  // tokens --scale: 'site', a JSON file, or false to only list
		jobs: 1,                        // cssdiff --jobs per layout call; default: none, cssdiff uses every CPU
		parallel: 10,                   // cssdiff layout calls at once (default: the CPU count)
		shards: 20                      // layout calls per viewport (default: 1, or twice `parallel` with `jobs`)
	}
};
```

Paths are relative to the config file. Every `cssdiff` key is optional.

```json
{ "scripts": { "lint": "biome check . && tsumikit-check" } }
```

## Constraints

`cssdiff layout` always runs with `--config`: the kit's [`gate/constraints.default.json`](../gate/constraints.default.json) merged with your `cssdiff.config` file ([cssdiff's schema](https://github.com/DorskFR/cssdiff/blob/main/docs/config.md)). An entry of yours with the same `name` replaces the kit's; other entries add to them. The merged file is written to `<out>/constraints.json` and printed in `--json` under `config.cssdiff.constraints`.

| Kit default | Rule | Catches |
| --- | --- | --- |
| `page actions`: at most 2 rows made only of button-likes (`button`, `[role=button]`, `a.btn`, a kit `Button` or `IconButton`, `input` of type `button`, `submit` or `reset`) in `main`, a `PageShell` or a dialog; navigation (`nav`, `[role=navigation]`, `[role=menu]`, `[role=tablist]`) and single-tab-stop widgets (`[role=radiogroup]`, `[role=listbox]`) and disclosure toggles (`[aria-expanded][aria-controls]` without `aria-haspopup`) and buttons inside a field (an `InputGroup` adornment, like the Composer's send button) and per-item rows (`li`, `tr`, rows, options, menu items, as `repeated-action`) are left out, and so are links that are not buttons, like a rail of card links | `action-rows` | stacked button rows |
| `page actions`: each action once per `main`, `PageShell` or dialog, per-item copies (`li`, `tr`, rows, options, menu items) exempt | `repeated-action` | ten Play buttons from an `{#each}` outside a list, which `tsumikit-lint` cannot see |
| `page content`: at most 48 px of inset from a `PageShell` to its content, a `dialog` (top layer) left out | `inset` | nested paddings inside the shell gutter |
| `nav label`: links and buttons in a `nav` on one line, except a `NavBar` stacked with `labels="fit"` (two clamped lines by design), whose links are not button labels either; `button label`: the label of every button on one line: a kit `Button` or `OptionButton` through its label element (`.btn-label`, `.btn-stack-label`, `.btn-layer-label`, `.opt-label`, so a description row is not a second line), a kit `Button` without a label element (icon, box, square, chip) whole, any other button whole; tappable `Card`s, `Link`s, `Gauge`s, `Metric`s, `Dropzone`s and the `RichSelect` trigger are multi-row blocks, not labels; all may end in an ellipsis (`truncate`) | `single-line` | wrapped labels, labels cut without an ellipsis |
| `page title`: `h1` and `header .title` texts unique | `unique-text` | a header title repeating the `h1` |

```jsonc
// design/constraints.json
{
	"constraints": {
		"action-rows": [{ "name": "page actions", "scope": "main", "max": 1 }],
		"single-line": [{ "name": "card title", "scope": ".card", "selector": "h3", "truncate": true }],
		"contrast-exceptions": [{ "selector": ".hero h2", "reason": "white on a dark scrim, reviewed" }]
	}
}
```

## Baseline

To adopt the gate on an app with existing findings, record them once, then fail only on new or worse ones:

```sh
npx tsumikit-check --update-baseline   # writes the config's "baseline" file
npx tsumikit-check                     # known findings pass, new and worse ones fail
```

One file holds every stage: `tsumikit-lint` findings and cssdiff `layout` and `tokens` findings, each by a fingerprint (stage, rule, file or page, and for layout cssdiff's `anchor` and `fingerprint`: the element by its nearest id, tag, classes without framework hashes and role, the message without hashes or numbers) with how many times it occurs and its measure (rows, repeats, pixels, contrast missing, elements). A rebuilt scoped class or a sibling added above keeps a finding known; a moved element is a new one. A version 1 file (element paths) is still read by its old keys, and the `baseline` stage says to rewrite it with `--update-baseline`. It only shrinks:

- **New or worse fails.** A fingerprint the file does not hold, one more copy of a known one, or a bigger measure (a 5-row stack becoming 6) fails its stage. One fixed and one new is not a wash: the new one fails.
- **Fixed must be pruned.** A recorded finding that is gone or better fails the `baseline` stage until `--update-baseline` removes or lowers it, so it cannot come back unnoticed.
- **Checking less fails.** The file records what the run checked: the lint rules that ran and the paths, the rules a lint config skips for whole files, every rendered page (entry × viewport × theme), the desktop widths and each entry's own `widths`, stresses, `--fail-on`, constraints with their bounds, contrast exceptions, the required coverage and the token scale. A run that drops any of them fails the `baseline` stage, naming it: removing a theme, skipping or dropping an entry, `lint.disable`, a narrower `lint.rules`, a new per-file lint exemption, the breakpoint widths after a baseline recorded with `--full-sweep`, a narrower `failOn`, a raised constraint `max`, a contrast exception that excuses text on a recorded page where it excused none, an entry checked at fewer widths than it was (its own, or the ones it inherited before it set its own). A kit default constraint the kit itself changes in a release is not checking less; replacing it with your own entry of the same `name` is compared like any other.
- **An exception for newly covered pages is a new allowance.** The file records, per page, which contrast exceptions excused text there (from cssdiff's contrast coverage). An exception that excuses text only on pages the file never recorded (an area rendered for the first time, such as captions over a `<video>`, which cssdiff cannot measure) checks nothing recorded less: the `baseline` stage passes and reports `N contrast exceptions apply only to newly covered pages: <selectors>`, and `--update-baseline` records it. Once recorded, those pages are judged like the others. cssdiff names excused text by the exception's `reason`, so exceptions sharing a reason are each counted on every page one of them matched: give each its own reason. A file written before this record existed is judged on its page list: an added exception that excuses text only on pages it does not list is a new allowance, one on a listed page checks less, and `--update-baseline` writes the record. A run that reports no contrast coverage treats any added exception as checking less.
- **`--update-baseline` never grows it.** It writes the first file, and after that only a smaller one: it is refused, leaving the file as it was, when the run has a new or worse finding, checks less, or a stage did not finish. A failed render is never recorded.
- **A push may not grow it either.** `--pushed` compares the pushed baseline with the one the remote has (or the merge base with `origin/HEAD` for a new branch): an added entry, a grown one or a narrower scope fails, so deleting and re-recording the file does not pass. Introducing the file the first time is allowed and reported, and so is a contrast exception that applies only to pages the remote file does not record.

`tsumikit-lint --json` must list every composition rule (`raw-action-row`, `duplicate-action-id`, `page-inset`, `fixed-content-width`): a lint run without one is an error, whatever the config says.

## Skipped text

cssdiff skips the text blocks it cannot judge (`text-wrap: balance | pretty`, `hyphens: auto`, line clamps…) and checks no rule on them. Every layout stage counts them, unique per page, and says so: `… ; 412 text blocks skipped (not checked) on 96 pages: text-wrap: pretty 380, text-wrap: balance 32`. A page whose skipped blocks exceed `maxSkippedShare` percent of its text blocks (elements with text of their own in the rendered page) is a `skipped` error. The baseline records each page's count and the share: more blocks skipped on a recorded page, or a higher share, is checking less. A page the baseline does not hold yet is judged on its own findings (its `skipped` errors).

## Consumer data in tokens

Colours and sizes that come from your data (a label's colour, a theme swatch, an avatar's pixel size) are not design choices, and the token scale cannot hold them. The element that carries such a value in its inline style says so with `data-tsu-data`: `color`, `size`, or both (`data-tsu-data="color size"`). Kit components that take a colour or a numeric size set it themselves; set it on your own elements the same way:

```svelte
<span class="label-dot" data-tsu-data="color" style:background-color={label.colour}></span>
```

`cssdiff tokens` then reads a copy of the page with that element's inline colour declarations (`color`, `background`, `border-*-color`, `fill`, `stroke`…, and custom properties whose value is a colour) set to `var(--accent)` and its size declarations (widths, heights, font size, line height, spacing, radii, border widths, and custom properties whose value is a length or a number) removed, so neither the element nor what derives from those custom properties is reported. Tints and edges your stylesheet derives from `currentColor` are checked as the accent's: `color-mix(in srgb, currentColor 12%, transparent)` is `--accent-tint`, a 17% mix is still off the scale. Everything else is still checked, that element's stylesheet values included: the mark covers your data, never the kit's or the app's own styles.

The `tokens` stage reports a `data-allowance` error, and fails, for a mark on an element whose inline style carries no value of a kind it names, and for an unknown kind. A mark on chrome (a heading, a button, a panel with no inline data value) cannot hide its values.

## Runs sharing an output directory

One run at a time uses an output directory: a second `tsumikit-check` on the same `out` (a pre-push hook while you iterate) says `waiting for the tsumikit-check run (pid …) using …` on stderr, waits for the first, then reuses what it rendered and checked. A lock left by a run that died, or an empty one older than 10 s, is taken over. After three stage timeouts of waiting it gives up with exit 2 and `design gate error: <out> is in use by another tsumikit-check or tsumikit-render (pid …)` as the last line (in `--json`, a report with `ok: false` and that reason). `tsumikit-render` takes the same lock and waits the same way, up to 15 minutes.

## Speed

| | Default | Opt-in |
| --- | --- | --- |
| Desktop widths | the kit breakpoints (640, 768, 1024) and the pixel on each side, plus 320, 390, 768, 1280, 1440: 13 widths | `--full-sweep` (or `widths: 'full'`): every 8 px from 320 to 1440, 141 widths, for a nightly run |
| Pages checked | only pages whose HTML changed since the last run with the same cssdiff (version and binary), arguments and constraints; the others reuse that run's findings, which still count and still fail | `--no-cache`: render every entry, check every page |
| Parallelism | one cssdiff call per viewport, using every CPU | `cssdiff.jobs` (e.g. 1): the pages to check split into shards run side by side, `parallel` at once |
| Entries | all | `--entries 'atoms.Button.*,route.index'`: ids or globs, for local iteration |

Asset names are content hashes, so a page's HTML changes whenever its CSS, fonts or images do. Tokens read the values each desktop page renders at its layout widths, cached with that page's layout result. Byte-identical pages (an entry's phone and desktop render) are checked once, and an element counts once in a value's `elements`. A page with consumer data marks, or with no desktop copy, gets a cheap census-only run on its allowance copy at cssdiff's default viewports. Tokens compare every page with every other (near-duplicates) in one `tokens --census` call, which an unchanged census skips. An `--entries` run caches its tokens result apart from the full run's.

A shard fails closed: a cssdiff call that checks fewer pages than it was given, reports one it was not given, or exits with another code than its findings mean is an error, and nothing from it is reused.

`--entries` is refused with `--update-baseline` and `--pushed`. With a baseline, its findings are still matched one by one (known ones pass), but the `baseline` stage is skipped: a subset cannot show what was fixed or dropped. The other entries' pages and cache are kept for the next full run.

## Results are bound to their inputs

`--json` reports `inputs`: a `digest` over every file the run read (the config, the manifest, every module and CSS file each view and fixture imports, every linted file, `tsumikit-lint.config.json`, the constraints, the baseline), the tool versions (Node, cssdiff, the kit's own gate and lint code, Svelte and Vite through the render key) and the effective config, with the per-file hashes under `files`. Same digest, same result.

### Pre-push hook

`--pushed` reads the refs git gives a pre-push hook on stdin and checks the pushed commits, not whatever happens to be in the working tree: before and after the run it lists the files that differ from each pushed commit (changes, staged or not, and untracked files) and fails when the check read any of them. Unrelated edits elsewhere do not block a push. No worktree or export is made, so the render cache stays warm.

```sh
#!/bin/sh
# .githooks/pre-push   (git config core.hooksPath .githooks)
exec npx tsumikit-check --pushed
```

```console
$ git push
…
pushed: FAIL refs/heads/main (3ead0d7c7c1b): the working tree differs from the pushed commit in 1 file the check read: src/routes/album/AlbumView.svelte. Commit or stash them (git stash -u) and push again.
design gate failed: pushed content in 6.2s (inputs 1a9736ccd755)
```

Several refs pushed at once are each checked against the same run. A ref whose content the working tree does not hold (pushing a branch you have not checked out) fails the same way.

## Output

```console
$ npx tsumikit-check
tsumikit-check: manifest design/manifest.mjs, themes light,dark, widths breakpoints (320,390,639,640,641,767,768,769,1023,1024,1025,1280,1440)
ok      lint           no problems in 41 files  (0.4s)
ok      cssdiff        0.24.0 at /home/me/.local/bin/cssdiff  (0.0s)
ok      render         12 rendered, 0 unchanged; 48 pages  (3.1s)
FAIL    layout:phone   2 errors, 0 warnings on 24 pages  (1.2s)
        row-mismatch     phone/album.dark.html html > body > main > … > button.btn-box-lg[2]  height differs from …  390–844px
        clipped          phone/album.dark.html html > body > main > … > li.nowrap  cut off by …  390–844px
ok      layout:desktop 24 pages, 3 warnings; 2 checked, 22 unchanged since the last run  (0.4s)
ok      tokens         48 pages, 0 near-duplicates  (0.9s)
design gate failed: layout:phone fail in 4.6s
```

A failed run names every reason on its last line, one per stage that did not pass, so `FAIL` never stands alone:

```console
design gate failed: layout:phone: 2 contrast (2 new, 0 worse than the baseline), contrast coverage under 100% on 3 pages | baseline: checks less than the baseline: desktop/album widths 320,1440 narrowed to 1440 in 5.0s (inputs 1a9736ccd755)
```

Exit status: 0 passed, 1 failed (the reasons above), 2 a usage or config error, or a run that could not finish (the output directory still in use after waiting, see below, or a crash), named on the last line as `design gate error: …`.

`--json` prints one report on stdout and nothing else: the stage lines, the summary line and every log of the render (Vite and its plugins, such as Paraglide's compile messages, fixtures, views) go to stderr, so `tsumikit-check --json | jq .` always parses, however big the report and however slow the reader. The report holds the effective config, `inputs`, and per stage `status`, `summary`, `findings` (rule, severity, file:line or page, entry, theme, viewport, element, widths; for constraints `role`, `selector`, `measured`, `allowed`; with a baseline, `baseline: new | worse | known`) and cssdiff's per-page `coverage`, with `ok` and `reasons` (the failure reasons, empty on a pass). With `requireContrastCoverage`, every page × theme × viewport class under it is a `contrast-coverage` finding, and a page cssdiff reports no coverage for is one too.

## Manifest

The manifest lists what to render. Tsumikit ships the runner; the entries are yours.

```js
// design/manifest.mjs
export default {
	vite: '../vite.config.ts',               // your Vite config; its directory is the Vite root
	css: ['../src/app.css'],                 // global CSS, in the order the app loads it
	themeAttribute: 'data-theme',            // set on <html>; 'class' adds a class instead
	modes: { brand: 'dark' },                // modes of themes no rendered module registers (see below)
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
			widths: { desktop: '1024..1440:32' }, // default: the config's widths on desktop, --device mobile's on phone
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

Each page's `<html>` carries what the theme store sets at runtime: the theme attribute and `data-mode="light|dark"`, so rules keyed on `[data-mode="light"]` are judged as the app shows them. The mode comes from `modes` in the manifest, else from the theme registry: the kit's themes and any `theme.register()` that runs in a module the entry renders. A theme registered only in your app's entry point (`main.ts`) needs its line in `modes`. A theme with no known mode renders without `data-mode`, and fails the render if the CSS keys a rule on `[data-mode]`.

| Entry key | Meaning |
| --- | --- |
| `id` | letters, digits, `.`, `_`, `-`; names the pages `<viewport>/<id>.<theme>.html` |
| `view` | a Svelte component: a view, a page component, a fixture wrapper |
| `fixture` | a module whose default export is the props, or a function `({ id, state }) => props` (may be async); a named `context` export (object or `Map`) is passed as Svelte context |
| `props`, `context` | inline props and context, applied over the fixture's |
| `widths` | the widths this entry is checked at: a list (`'360,390'`) or a range (`'320..1440:16'`) for each of its viewports, or `{ phone, desktop }` to set one and let the other inherit. Inherited: the config's `widths` on desktop, cssdiff's `--device mobile` viewports (390×844 and 844×390) on phone. A phone list runs at 844 px high, still with `--device mobile` |
| `state` | `loaded` (default) fails on any spinner, skeleton or `aria-busy`; any other value (`loading`, `showcase`…) allows them |
| `expect` | selectors that must match: a string means at least one; `{ selector, count }`, `{ selector, min, max }` |
| `openDialogs` | adds `open` to every closed `<dialog>`, as `showModal()` would; dialogs are closed in server output. The page behind is inert, as in a browser: a `tap-target` or `overlap` finding pairing an element inside such a dialog with one outside it is left out, and the layout summary counts them. A `<dialog open>` in your markup is not modal and is checked as is |
| `openPopovers` | shows each `[popover]` marked `data-open` (a kit `Popover`, `Menu`… rendered with `open`), as `showPopover()` would: the `popover` attribute goes, so the panel is laid out where it sits in the markup. Pairs across it are left out as for `openDialogs`: a click outside an open popover only closes it |
| `wrapper`, `wrapperProps` | a component rendered around the view, as the page around it does; it gets `view` (the component), `exports` (the view module's exports), `props` and `wrapperProps` |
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
| A theme with no known mode, when the CSS keys a rule on `[data-mode]` | `theme "x": the CSS keys rules on [data-mode] but the theme has no known mode…` |
| A `modes` value other than `light` or `dark` | `"modes" gives theme "x" the mode "dim" (light or dark)` |

A failed entry writes no page, so cssdiff never checks stale output.

## Output directory

```
.tsumikit/render/
  phone/<id>.<theme>.html     phone/assets/<hash>.css|.woff2|…
  desktop/<id>.<theme>.html   desktop/assets/…
  report.json                 every entry: rendered, unchanged, skipped (with the reason) or failed
  cache.json
  .cssdiff-cache/<binary>/    cssdiff findings per page, reused while the page is unchanged; one directory per
                              cssdiff binary (version and content), the 4 most recently used kept
```

Each page links the global CSS and the scoped CSS of every component its view imports (collected from Vite's module graph, as SvelteKit does), with fonts and images copied under content-hashed names. Same inputs give byte-identical files.

An entry is rendered again only when one of its inputs changed: the entry itself, any module its view or fixture imports, the global CSS and the files it references, the Vite config, or the Svelte, Vite, Node or harness versions. When nothing changed, Vite is not started. Each input is hashed before Vite first reads it, so a file edited during a run is rendered again next time.

The render's Vite server watches no file, whatever the Vite config or its plugins ask: a file saved during a run never reloads a module half-way through it.

`tsumikit-render --manifest design/manifest.mjs` runs the render alone (`--out`, `--theme`, `--no-cache`, `--json`).

## On Tsumikit itself

```sh
npm run check:design
```

[`tests/design-gate/manifest.mjs`](../tests/design-gate/manifest.mjs) is generated, not listed: one entry per demo example (every `src/demo/<family>/<Component>/*.svelte`, the files the demo registry loads, inside [`DemoPreview.svelte`](../tests/design-gate/views/DemoPreview.svelte), the preview container of the demo page, laid out by the example's `meta.layout`), one per route page (`/composition` included; the two that cannot be static are skipped with a reason), and three gate fixtures (an album, an open dialog, an open menu). A test fails when a demo family, example or route has no entry. Each renders at phone and desktop in the default dark theme, `light`, `highcontrast` and `sepia`, into `tmp/design-gate`. Lint covers `src/lib`, `src/demo` and `src/routes` with [`tsumikit-lint.config.json`](../tsumikit-lint.config.json): the atoms that are the raw controls (Button, Checkbox, Input, Select, Slider, Switch, Textarea) skip `no-raw-control`; everything else gets every rule. It runs in `npm run lint`, in the pre-push hook (`--pushed`) and in CI, with no baseline file: a test fails if one is added.
