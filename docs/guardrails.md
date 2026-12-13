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

Output is `file:line:col  rule  message` plus a per-rule summary; exit code is 1 when anything is reported, 2 on usage errors.

| Rule | Flags |
| --- | --- |
| `no-raw-color` | hex / rgb / hsl literals outside `:root` / `[data-theme]` blocks (custom-property definitions and `var()`-composed colors are fine) |
| `spacing-scale` | px / rem in padding, margin, gap, inset and top/right/bottom/left that is not a `--sp-*` token; `0` and `1px` hairlines allowed; suggests the token |
| `no-raw-control` | raw `<button>`, `<input>`, `<select>`, `<textarea>` instead of the atoms |
| `one-primary` | more than one `variant="primary"` that can render at the same time (if/else branches are exclusive, snippets are separate) |
| `no-raw-font` | `font-family` other than `var(--font-*)`; `--font-mono` outside code-ish elements (use `--font-numeric` / `--font-label`) |
| `breakpoints` | media-query widths other than 40rem/640px, 48rem/768px, 64rem/1024px (and their max-width complements like 39.999rem / 639.98px) |
| `motion` | `transition` / `@keyframes` on properties other than transform, opacity, color, background-color, box-shadow, filter (and other paint-only properties); `transition: all` |
| `img-alt` | `<img>` without `alt` |

Suppress a single line with a comment on the line above (or at the end of the line):

```css
/* tsumikit-lint-ignore spacing-scale */
padding: 3px;
```
```svelte
<!-- tsumikit-lint-ignore no-raw-control -->
<button type="button" class="chip">…</button>
```

Omit the rule id to ignore every rule on that line. In app code, read the breakpoint list from `breakpoints` in the main entry.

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

| Rule | Flags |
| --- | --- |
| `overflow-x` | the page scrolls sideways; names the element that widens it |
| `action-rows` | more than two rows made only of buttons stacked on each other (rows with text beside the button, navigation and rows separated by content do not count) |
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

A finding fails the run unless its key is in `floor-baseline.json`. `--accept "<reason>"` adds the new ones with that reason; a full run removes entries that no longer occur, so the file only shrinks on its own.

A full run with nothing new writes `.floor/stamp.json`: a hash of the files under `sources`, the config and the baseline, as git blob ids. `verify` recomputes it, so the push hook needs no browser:

```sh
#!/bin/sh
# .githooks/pre-push
while read -r _ sha _ _; do
	[ "$sha" = 0000000000000000000000000000000000000000 ] || npx tsumikit-floor verify --rev "$sha" || exit 1
done
```
