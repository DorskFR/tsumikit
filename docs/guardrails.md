# Guardrails

[Back to the README](../README.md)

## Design lint (`tsumikit-lint`)

The package ships a dependency-free CLI that flags drift from the kit's rules in your `.svelte` and `.css` files (it only needs node and the `svelte` peer).

```sh
npx tsumikit-lint            # lints ./src
npx tsumikit-lint src lib/styles/app.css
npx tsumikit-lint --json src # CI-friendly
npx tsumikit-lint --rule spacing-scale,breakpoints src
npx tsumikit-lint --disable no-raw-control src
```

Output is `file:line:col  rule  message` plus a per-rule summary; exit code is 1 when anything is reported, 2 on usage errors. `--json` prints `{ files, rules, errorCount, findings }`; each finding has `file`, `line`, `column`, `rule`, `severity` (`"error"`) and `message`, and `rules` lists the rules that ran.

| Rule | Flags |
| --- | --- |
| `no-raw-color` | hex / rgb / hsl literals outside `:root` / `[data-theme]` blocks (custom-property definitions and `var()`-composed colors are fine) |
| `spacing-scale` | px / rem in padding, margin, gap, inset and top/right/bottom/left that is not a `--sp-*` token; `0` and `1px` hairlines allowed; suggests the token |
| `no-unknown-token` | `var(--x)` without a fallback when neither the kit nor the project defines `--x`: the browser drops the declaration silently. Names the nearest token (`--radius-md` → `--r-md`). Definitions are read from the whole project (the nearest `package.json`), its scripts and the stylesheets it imports, also when you lint one file |
| `no-deprecated-token` | `var()` of `--fs-2xs`, `--fs-md`, `--fs-3xl`, `--fw-medium`, `--sp-1-5`, `--sp-5`, with the replacement. The tokens still work; a name your project defines itself is left alone |
| `layout-gap` | a unitless or named `gap` (`"3"`, `"md"`) on `Stack`, `Cluster`, `AutoGrid`, `Card`, `MasterDetail`: `gap` is a CSS value, so these give no gap. Suggests the `--sp-*` token |
| `no-raw-control` | raw `<button>`, `<input>`, `<select>`, `<textarea>` instead of the kit's; an input names its component by `type` (`radio` → `RadioGroup`, `file` → `FileButton`, `range` → `Slider`) |
| `one-primary` | more than one `variant="primary"` that can render at the same time (if/else branches are exclusive, snippets are separate) |
| `no-raw-font` | `font-family` other than `var(--font-*)`; `--font-mono` outside code-ish elements (use `--font-numeric` / `--font-label`) |
| `breakpoints` | media-query widths other than 40rem/640px, 48rem/768px, 64rem/1024px (and their max-width complements like 39.999rem / 639.98px) |
| `motion` | `transition` / `@keyframes` on properties other than transform, opacity, color, background-color, box-shadow, filter (and other paint-only properties); `transition: all` |
| `img-alt` | `<img>` without `alt` |
| `raw-action-row` | a kit button, raw `<button>`, or a row holding a button or two links, rendered right before or after a managed header, or buttons written inside a header's children/snippets. Fix: pass them as `secondary` actions (`{ id, label, onselect | href }`) so the header moves them into More |
| `duplicate-action-id` | two static actions with the same `id` + `target` in one managed header (`primary` and `secondary` together). Same id on another `target`, and the branches of a `cond ? [...] : [...]`, are allowed |
| `page-inset` | horizontal padding/margin (`padding`, `margin`, `*-inline*`, `*-left/right`, any non-zero value, tokens included), or gutter utilities (`px-*`, `mx-*`, `.container`…) on a page section inside a managed shell. Vertical spacing and negative bleeds (`calc(-1 * var(--sp-4))`) pass; a nested `Container` is left alone because `PageShell` renders it flush |
| `fixed-content-width` | `width` / `min-width` / `inline-size` in px, rem or em on anything inside a managed shell. `max-width`, `%`, `min()` / `clamp()` and `var(--*)` sizes (e.g. `var(--icon-lg)`) pass; icon-sized values name their token |

Suppress a single line with a comment on the line above (or at the end of the line):

```css
/* tsumikit-lint-ignore spacing-scale */
padding: 3px;
```
```svelte
<!-- tsumikit-lint-ignore no-raw-control -->
<button type="button" class="chip">…</button>
```

Omit the rule id to ignore every rule on that line (composition rules excepted, see below). In app code, read the breakpoint list from `breakpoints` in the main entry.

### Adopting the lint in an app with existing findings

```sh
npx tsumikit-lint --baseline tsumikit-lint.baseline.json --write-baseline src   # once
npx tsumikit-lint --baseline tsumikit-lint.baseline.json src                    # hook, CI
npx tsumikit-lint --baseline tsumikit-lint.baseline.json --prune-baseline src   # after fixing some
```

The baseline holds a number of findings per file and rule, so moving lines does not disturb it. A file with more findings of a rule than recorded fails and lists all of them; fewer also fails until you prune, so the numbers only go down. `--write-baseline` refuses to replace an existing file and `--prune-baseline` never adds. Linting only the staged files works: entries for other files are left alone. A renamed file counts as new. After an upgrade that adds rules, delete the file and write it again.

### Composition rules

The last four rules stop source from going around the kit's page composition: the header owns the title, one primary and the ordered secondaries (with overflow to More), the shell owns gutters and column width.

**Managed components** are recognised by import from `@dorsk/tsumikit` (or a subpath), including renamed imports (`import { DetailHeader as Header }`), namespaces (`<K.DetailHeader>`), `const H = DetailHeader` aliases and `<svelte:component this={H}>`. Defaults:

| Role | Components | Governs |
| --- | --- | --- |
| header | `DetailHeader`, `ActionBar` | `raw-action-row` (its rendered neighbours, and buttons in its children or snippets), `duplicate-action-id` (its `primary` / `secondary` props) |
| shell | `PageShell` | `page-inset` (its direct children and the `<section>` / `<article>` right under them), `fixed-content-width` (everything inside it) |

Extend the lists (never replace them) in `tsumikit-lint.config.json` at the project root, or pass `--config <file>`. A plain name is a kit export; `module#export` names your own wrapper:

```json
{
  "composition": {
    "headers": ["$lib/AlbumHeader.svelte#default"],
    "shells": ["$lib/MediaShell.svelte#default"],
    "actionProps": ["actions"],
    "sources": ["$lib/kit"]
  }
}
```

A component that *is* a raw control (your own button primitive) can skip a rule for the whole file, with a reason. Paths and globs are relative to the config file; composition rules cannot be skipped this way:

```json
{
  "overrides": [{ "files": ["src/lib/ui/Button.svelte"], "disable": ["no-raw-control"], "reason": "the app's button primitive" }]
}
```

What the lint follows: `{#if}` / `{:else}` branches (exclusive, so a header in one branch and a row in the other pass), `{#key}` / `{#await}`, snippets defined in the same file and rendered with `{@render}` or passed as props, scoped `<style>` rules whose selector it can prove (tags, classes, ids, `>` and descendant combinators, simple pseudo-classes), inline `style="…"` and `style:` directives, static `class` tokens and `class:` directives, and top-level `const` / `{@const}` action arrays including spreads of literal arrays.

**Left to the rendered check** (`tsumikit-check` on the static render): the lint emits nothing when proof needs runtime values. That covers `{#each}` loops (a row of buttons built by a loop, buttons inside a header via a loop), action arrays built with `.map()`, function calls, `$state` or props, spreads of unknown arrays (known items are still checked), dynamic `class={…}` / `style="…{x}"` values, `:global`, sibling (`+`, `~`), attribute and `:is()` / `:has()` selectors, nested CSS rules, styles in other components, and snippets or children that cross a component boundary.

**Exceptions** are per line and need the rule id and a reason after `--`:

```svelte
<!-- tsumikit-lint-ignore page-inset -- hero artwork bleeds to the viewport edge -->
<section class="hero">…</section>
```

A blanket `tsumikit-lint-ignore` or one without a reason does not cover a composition rule (the finding says why), there is no file- or project-wide form, and `--disable` refuses these rules (exit 2). `--rule` can still narrow a run; the `rules` array in `--json` shows which ran.

As a git pre-commit hook:

```sh
#!/bin/sh
set -e
files=$(git diff --cached --name-only --diff-filter=ACMR -- '*.svelte' '*.css')
[ -z "$files" ] || printf '%s\n' "$files" | xargs npx tsumikit-lint
```

## Dev-mode design warnings

In development, `AppShell` starts a DOM audit (`src/lib/dev-audit.ts`) that console.warns once per issue, prefixed `[tsumikit]`, with the offending element:

- more than one visible primary `Button` in the same `main` or dialog (modal and page are counted separately);
- `Button`/`IconButton` without an accessible name;
- on coarse pointers, interactive elements whose hit box is under `--touch-target` (kit controls are accepted at `--touch-target-compact`; controls carrying the kit's touch slab are not flagged; opt out per element with `.hit-compact`);
- text over an `Artwork`/`img` without a `Scrim` (or any opaque background).

Without `AppShell`: `import { startDesignAudit } from '@dorsk/tsumikit/dev-audit'; startDesignAudit();`. The audit is guarded by `import.meta.env.DEV`, so production bundles contain none of it.

## Design floor (`tsumikit-floor`)

`tsumikit-lint` reads source. `tsumikit-floor` opens the running app in Chromium, at phone (390x844) and desktop (1440x900), and fails on what nobody should ship. It needs `playwright` or `@playwright/test` in the app.

```sh
npx tsumikit-floor                    # every page in floor.config.mjs, both sizes
npx tsumikit-floor --page album       # one page; writes no stamp
npx tsumikit-floor verify             # exit 0 only if the last passing run covers this exact UI source
npx tsumikit-floor verify --rev HEAD  # same, for a commit
npx tsumikit-floor rules
```

```js
// floor.config.mjs, next to package.json
export default {
	base: 'http://localhost:5173',
	sources: ['src'],
	pages: [
		{ name: 'library', path: '/library' },
		{
			name: 'player',
			path: '/library',
			steps: async (page) => {
				await page.click('[data-journey="library-play"]');
			}
		}
	]
};
```

`steps` receives the Playwright page, for states no URL reaches; a page may carry `viewports: ['phone']`. When a modal dialog is open, only the dialog is checked. Other keys: `viewports`, `ignore` (selectors whose subtree is skipped), `ignoreErrors` (console and request patterns), `maxActionRows`, `minTarget`, `storageState`, `setup(context)`.

A page that stacks independent examples (a component catalog, a style guide) sets `regions: '.example'`: each match is checked as a page of its own by `action-rows`, `control-mix`, `row-height` and `duplicate-title`, and everything outside the regions is one more, so a row in one example never stacks with the next. A region that shows states or variants on purpose (a loading showcase, a grid of button sizes) carries `data-floor-showcase="<reason>"` (or is declared in the config as `showcase: [{ selector, reason }]`): with `allowShowcase: true` it skips `stuck-busy`, `action-rows` and `control-mix`, and nothing else; every such region is listed in the output with its reason and its busy count. A region that composes a real screen is not a showcase. Without `allowShowcase` (the default, for apps) a marker is itself a `showcase` finding and its busy state counts, and so is a marker without a reason. `tsumikit-check` honours the same marker only with `cssdiff.allowShowcase: true`, and then only in `action-rows`.

| Rule | Flags |
| --- | --- |
| `overflow-x` | the page scrolls sideways; names the element that widens it |
| `action-rows` | more than two rows made only of buttons stacked on each other (rows with text beside the button, navigation, rows separated by content and per-item rows inside `li`, `tr`, rows, options or menu items do not count) |
| `control-mix` | icon-only buttons in one group where some are boxed and some bare (one boxed button among three or more is emphasis and passes) |
| `row-height` | boxed controls on one row with different heights |
| `duplicate-title` | the same title-sized text shown twice (list rows excluded) |
| `clipped-text` | text cut by its box with no ellipsis or line clamp |
| `broken-image`, `stretched-image` | an image that failed to load, or drawn wider than its pixels |
| `stuck-busy` | a spinner, skeleton or `aria-busy` still visible 5 s after the page went idle |
| `overlap` | a control whose centre is covered by another element |
| `covered` | text or a control that starts under a top bar, or stays under a bottom bar when scrolled to the end |
| `small-target` | on the phone, a touch target under 24px with no hit slab, when another target sits within its 24px box or it is under 16px |
| `unnamed-control` | a button with no accessible name |
| `page-error`, `request-failed` | an uncaught error or `console.error`; a same-origin request or an image answering 4xx/5xx |

Each page prints its findings numbered, and `.floor/shots/<page>-<viewport>.png` shows the same numbers on the first screen. Add `.floor/` to `.gitignore`.

`--snapshots` also writes `.floor/snap/<page>-<viewport>.html`, the rendered DOM with its CSS inlined and no scripts, so tools that read static HTML can check a client-rendered app: `cssdiff layout .floor/snap/album-phone.html`, `cssdiff tokens --scale site .floor/snap`.

A finding fails the run unless its key is in `floor-baseline.json`. `--accept "<reason>"` adds the new ones with that reason; a full run reports entries it no longer finds and `--prune` removes them.

A full run with nothing new writes `.floor/stamp.json`: a hash of the files under `sources`, the config and the baseline, as git blob ids. `verify` recomputes it, so the push hook needs no browser:

```sh
#!/bin/sh
# .githooks/pre-push
while read -r _ sha _ _; do
	[ "$sha" = 0000000000000000000000000000000000000000 ] || npx tsumikit-floor verify --rev "$sha" || exit 1
done
```

## Design gate without a browser (`tsumikit-check`)

`tsumikit-check` is one command for `npm run lint` and the pre-push hook: `tsumikit-lint`, then your views rendered to static pages through your own Vite config (`tsumikit-render`, which works with `ssr = false`), then `cssdiff layout` (phone and desktop, every theme, the kit's constraints plus yours) and `cssdiff tokens` on them. Every stage reports, a stage that cannot run is blocked, and a missing or outdated cssdiff fails the run. One baseline file that only shrinks lets an existing app adopt it; `--pushed` in the pre-push hook checks the pushed commits. Colours and sizes from your data are marked `data-tsu-data` and left out of the token check. Everything else (fixtures, constraints, baseline, data allowance, cache): [Design gate](design-gate.md).

Setup in a new app:

1. Install [cssdiff](https://github.com/DorskFR/cssdiff) 0.24.0 or newer on `PATH` (or point `CSSDIFF_BIN` at it). In CI, download the release binary by version and check it against the release's `SHA256SUMS`.
2. A manifest of the views to render, with fixture props:

   ```js
   // design/manifest.mjs
   export default {
   	vite: '../vite.config.ts',
   	css: ['../src/app.css'],
   	entries: [{ id: 'album', view: '../src/routes/album/AlbumView.svelte', fixture: './fixtures/album.js' }]
   };
   ```

3. The config, next to `package.json`:

   ```js
   // tsumikit.check.config.mjs
   export default {
   	manifest: 'design/manifest.mjs',
   	out: '.tsumikit/render', // gitignore it
   	themes: ['light', 'dark'],
   	lint: { paths: ['src'] }
   };
   ```

4. `npm run lint`:

   ```json
   { "scripts": { "lint": "biome check . && tsumikit-check" } }
   ```

5. The pre-push hook, which checks the pushed commits rather than the working tree:

   ```sh
   #!/bin/sh
   # .githooks/pre-push   (git config core.hooksPath .githooks)
   exec npx tsumikit-check --pushed
   ```

Tsumikit runs the same gate on its own demo in `npm run lint`, its pre-push hook and CI, with no baseline file.
