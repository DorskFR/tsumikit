# Components

[Back to the README](../README.md) · Live demo with every prop: <https://dorskfr.github.io/tsumikit>

Every component is exported from `@dorsk/tsumikit`. This page lists them by layer, then gives the
details that do not fit in a one-line summary. Layout and touch sizing are in
[layout.md](layout.md), custom properties per component in [styling.md](styling.md).

## Atoms

Text, Heading, Button, Input (`icon` inset leading glyph,
`clearable` + `onclear`, `shape="pill"`, `width` fixed + `flex: none`,
`onenter(value)`; the bare `<input>` DOM stays a plain `<input>` unless `icon`/`clearable`
is used), Textarea, Select (`options` array with per-option `icon`/`emoji`/`hint`/`disabled`;
the trigger overlays the selected option's glyph + muted hint on the native control), Switch, Checkbox (`size`
sm/md/lg as on `Switch`),
Slider (`ticks` draws a dot per step for a segmented slider; in a `dir="rtl"` context it fills from the right, and `reverse` runs the track right to left in a left-to-right page, e.g. a page slider for a right-to-left book; the track and thumb are the 44px touch target, the clickable tick labels under it are 24px targets (WCAG 2.5.8), because a taller hit area would cover the track or the next label), Progress, Gauge (vertical consumption cell, `variant` continuous/segments,
threshold tones via `warnAt`/`dangerAt`, `corner` snippet), Artwork (lazy cover image with seeded gradient + initials
fallback, `aspect`, `status` overlay, `srcset`/`sizes` passed to the `<img>`), Avatar (grapheme-safe initial or `glyph`, hue hashed from
`seed`/`name` or a fixed `tone`, `size` xs–lg or px, `shape` circle/square, `decorative`, corner `status`), Card (`tone` tints the surface for inline banners; `interactive` is a `role=button` only
when it holds no nested controls, and a consumer `onkeydown` runs first), Badge
(`tone` semantic palette (the shared `Tone`, `success` = `ok`, plus `muted`/`violet`) or `color` for any CSS colour, `size` xs/sm/md (sm/xs on `--fs-xs`), `dot`,
`icon`, `numeric`, `truncate`, `variant="text"` (no chip) or `"solid"` (filled with the tone),
`removable`/`onremove` or any
trailing action via `actionIcon`/`actionLabel`/`onaction` (on a clickable badge the action
sits beside the link/button, never inside it; on touch it is 44px tall but only 24px wide,
since a wider hit area would cover the badge label), `removed` mutes and
strikes the pill for a restorable entry), Dot (`ring` dark halo over artwork), Swatch (colour chip:
`color` any CSS colour, `size` sm/md/lg, `shape` circle/square, `label` → role=img
else aria-hidden, `interactive` renders a button with `onclick` + `aria-pressed`
from `selected`), VoiceBead (a voice as light in a bead of glass: `state`
listening/speaking/working/waiting/needs-you/muted/idle, `color`, `level` a function that says how loud
it is now, `label` words beside it; decorative, so it goes into a button that names the state; still
while it is quiet and with reduced motion), Divider (standalone
horizontal/vertical hairline, `tone`, `spacing`, optional centred label,
`decorative` to drop the `separator` role), Link (`tone`, `underline`
always/hover/none, default hover for navigation and titles; pass `always` inside prose, `align`, `block` for a
standalone link in a list: its own line box and a full 44px target on touch, so stacked links never share a hit area), Icon (open registry — pass a `children` snippet for
any custom SVG).

## Molecules

Control labels stay on one line: a long label in a Toggle, SegmentedControl segment,
FilterChips chip, Menu item, tab, Breadcrumb item, Pagination page, Disclosure / Accordion
header or collapsible SectionHeader ends in an ellipsis, keeps its full text as the accessible
name and shows it as `title` only while cut. Prose tables wider than their block scroll inside
it and inline `code` breaks anywhere; ChatBubble's sending state is a dashed edge, not a fade;
on touch screens NotificationItem titles, compact Disclosure rows, Menu items and Combobox and RichSelect options are 44px tall, and hit
slabs never reach over a neighbouring control.

Field (`grow`), IconButton (`filled` forwards to `Icon`, for a
filled pin/star toggle), SelectButton, Toggle, ToggleGroup (a labelled row of
independent pressed `Toggle`s, see [below](#togglegroup)), OptionButton (`value` +
`description` secondary text wired via `aria-describedby`, `onfocuschange(value)` on
focus/hover to drive a preview pane), Modal,
Popover (the panel is placed again whenever its size changes, so content that loads
after opening stays on screen; a panel taller than the room above or below its trigger
caps at the larger side and scrolls inside, so a long list on a phone never runs off the
screen and Tab keeps focus inside it; the default trigger keeps its padding, border and
box under a consumer reset such as `.app .row button { padding: 0 }`, while a `triggerClass`
trigger keeps zero-specificity chrome so your class wins), RadialMenu (a FAB that fans `Menu` items out as petals on an arc, see below), Menu (items take a free-form trailing `tag` + `tagTone`, or a `tag` snippet,
and an `attrs` object for `data-*`/test ids on the row; icons lead and
the check of a `pressed` item trails, in every menu; where any row has an icon, a row without
one keeps the empty column; selecting closes the menu unless `closeOnSelect={false}` or the item sets `keepOpen`;
rest props land on the trigger, `count`/`countMax` paint its corner badge and `panelStyle`
sizes the panel; an item with a `control` snippet renders as a non-button row hosting a native
`<select>` or nested Popover trigger, keeping the icon column, row height and ↑/↓ navigation;
labels may repeat, and an optional `id` keeps a row's identity when the list reorders),
ButtonGroup (child `Button`s joined into one control with per-segment variants, see
[below](#buttongroup)),
Tabs (omit `panel` for a strip-only tablist of document tabs: `closable` + `onclose(id)`
close through the ✕, Delete and middle-click, per-tab `leading` snippet, `title`,
trailing `actions` snippet; `tabMaxWidth` truncates long labels; `panelId` ties the strip to
a tabpanel rendered elsewhere, labelled by `{panelId}-tab-{value}`),
Breadcrumb (`maxItems` collapses the middle, `size` sm/md, `wrap={false}` keeps one
line with the current crumb ellipsised, `collapseCurrent` keeps only the ancestors),
RadioGroup (per-option `description` in every variant, announced via
`aria-describedby`; `onfocuschange(value)` fires once per newly focused/hovered option;
`variant="rows"`: bordered rows, per-option `note`,
`action(option)` trailing control that never toggles, `below(option)` inline panel),
Tooltip, Disclosure (single collapsible: `header` snippet, bindable `open` or `open` + `onchange` for
controlled mode, `chevron` start/end/false, `size="compact"` for strip rows, `lazy` renders the
panel content only from the first open on (kept after closing; closed content is absent from SSR
and find-in-page), native button with
`aria-expanded`/`aria-controls` over a panel that Ctrl+F and `#fragment` links can reach while collapsed, via `hidden="until-found"`; `region` makes it a labelled landmark), Accordion (a stack of Disclosures; items take a
`title` string or a `summary` snippet that receives the `item` it heads, per-item `open`/`onchange`,
`multiple=false` keeps one open, `variant="plain"` drops the outer border, `size` forwards to every item), CopyButton, FileButton, InputGroup (a field with inset
leading/trailing controls fused into one bordered unit, see below),
Dropzone, CodeBlock, Callout, EmptyState, ConfirmModal, Pagination, Toaster,
FilterChips (one row of filter chips with counts, single or `multiple`, `href` links,
edge fade only where chips are hidden, dropdown-chip form when they do not fit; see
[patterns.md](patterns.md#one-control-per-kind-of-choice)),
ThemePicker (popover grid of 2×2 palette swatches: bg · surface · text · accent per theme),
EmojiPicker (popover with a searchable EN+FR glyph catalogue, grouped tabs, roving-tabindex grid; pass `groups` to swap the catalogue; `size="sm"` sizes the trigger like a row of reaction `Toggle`s), FontScalePicker (popover with a stepped slider across the five text sizes), SoundSettings (popover with the sound switch, volume and preview; see [sound.md](sound.md)), SectionHeader, KeyValue, LoadMore,
SettingRow (name on the left, control on the right, all rows alike; with `value` the row is
covered by a ghost `Select`), SpeechBubble (words with a tail `from` the left or right, a tinted
`name`, optional `actions`; `tail` moves it down the side),
GitRef (branch chip + PR link tinted by state + `+N −N` diff; `collapse`
auto/never/glyph degrades to icons inside a narrow `.cq` container),
CapBar (consumption track with a draggable, keyboard-steppable cap handle that
shows a `N%` bubble while it is moved; `oninput` live, `onchange` on commit;
`marker`/`markerLabel`/`markerTone` draw a pace rule, `cap: null` plus
`clearAtMax`/`uncappedLabel` express "no cap", `layout`/`stackBelow` put the
readout above a full-width track, `capLabel`/`capValueText` localise the ARIA
strings),
StatusBar (thin `role="status"` row: `tone` idle/busy/ok/warn/error dot or spinner, `label` or
`children`, `trailing`), ChatBubble (`timestamp`, `footer` snippet, `markdown` body rendered
through `renderTrustedMarkdown` into `Prose` when there are no `children`),
Composer (`toolbarStart`/`toolbarEnd` snippets move attach + send into a row under the field),
Drawer (side-panel `<dialog>`: `side` left/right, or `bottom` for a full-width sheet
capped at 85dvh; `width` clamped to the viewport, full-screen
under 48rem; `flush` drops the body padding; `nav` page column that turns into a horizontal strip on narrow
screens, or `navMobile`; sticky `footer`; Escape / scrim / close button all close),
NotificationItem (tone icon, title, two-line `text` with Show more, relative `time`,
unread Dot, `state` label for resolved items, up to two `actions` plus a "…" Menu,
`requiresConfirm` asks inline, an `onaction` promise keeps the action pending;
see [NotificationCenter](#notificationcenter-and-notificationitem)),
Timestamp (`mode` date/time/datetime/relative/iso/`short-iso` for a locale-independent `YYYY-MM-DD`; `utc`; hover or click for a details popover; relative mode reads "5d ago", "2mo ago", "3y ago"; the trigger stays on one line and ellipsizes in a narrow row, its accessible name keeps the full value), WorkingDir
(fish-style path chip: ancestors abbreviate left to right as the slot narrows,
then the leaf ellipsises down to `minLeaf`; `full` skips the fit, `copy` makes it
a copy-on-click button; candidates via the `workingDirCandidates` helper).
Fieldset (bordered zone, legend rides the border; `droppable` makes it an HTML5
drop target with `accepts`/`ondrop`/`dropHint` — keyboard alternative is the consumer's job),
SortableList (reorderable list: grip drag on Pointer Events, keyboard grab, ↑/↓ arrows, see below),
Combobox (suggestion listbox for a field you render as `children` — an Input for
plain autocomplete or a Textarea for `@`/`#` mentions; the kit sets the field's
combobox ARIA and `aria-activedescendant`, floats the `role="listbox"` in the top
layer under the field or under the caret via `anchor="caret"`, and handles
ArrowUp/Down, Enter/Tab (`selectOn`), Escape and blur; `open`/`index` are
bindable, `onselect`/`onclose(reason)` report picks; `findTrigger`/`applyTrigger`
are exported for trigger-char detection and token replacement).

## Organisms

DetailHeader (detail page header: `title` as the page's only `h1`, `eyebrow`, `subtitle`,
`meta` facts joined by `·`, optional `artwork`, one ActionBar from `primary` + `secondary`;
stacks below 36rem of its own width, `bind:titleVisible` turns false once the `h1` scrolls
away so an app bar can show the title; see [patterns.md](patterns.md#detail-pages)),
ActionBar (one toolbar row: the primary, then secondaries in priority order, the tail moving
into a More menu as the bar narrows, decided by container queries so a static render is right
at any width; `maxInline`, `moreLabel`, `assumeWidth` (rem) for renderers without container
queries; an action `id` repeated on the same `target` throws in dev),
ConversationPanel / ConversationFeed (chat column + sticky
feed, see below), DataTable (generic `<T>`, typed columns + cell snippets; `headerSnippets[key]`
replaces a header cell (a select-all checkbox);
`layout="fixed"` makes column widths authoritative, `Column.truncate` /
`nowrap` / `hideBelow="sm|md|lg"` (container-query on the table's own box),
`hideHeader` clips the header but keeps it for assistive tech, `rowTone(row)`
paints a left accent bar + `data-tone`, `rowClass(row)`, `rowActions` snippet
for a hover/focus-revealed trailing cell (always visible on touch; under
`layout="fixed"` its column is 3.5rem wide),
`stickyOffset` for the sticky header's `top` (it sticks within the table's own
scroller, so give the table a bounded height), `size="sm"`, with the default `responsive="scroll"` the table scrolls sideways inside its own box (never the page) and a shadow marks the side with hidden columns (`data-overflow="start|end|both"` on the root, nothing when it fits; see [patterns.md](patterns.md#tables-on-phones)), `loading` (no rows:
`loadingRows` skeleton rows at data-row height, default 5; with rows: one trailing
skeleton row; `loadingLabel` is announced, not shown), `actions(row)` returning
`RowAction[]` (`{ id, label, icon?, onselect, danger?, disabled? }`: the first
`inlineActions`, default 1, are icon buttons, the rest a "…" `Menu`; coarse pointers
and stacked cards show at most one inline, and the buttons are 44px boxes on touch),
selection mode (`selectable`, `bind:selected` row keys, `bind:selecting`; the checkbox
column, header select-all and a floating `selectionActions(rows)` bar exist only while
selecting, the row menu gains a "Select" item, a row click toggles the row, Escape
or Done leaves and clears; the bar publishes `--selectionbar-h` so toasts stack above
it; labels via `selectionLabel`, `selectLabel`, `selectRowLabel`, `selectAllLabel`,
`doneLabel`), sortable columns ordering Dates by time, numbers and numeric strings numerically and other
strings case-insensitively (`Column.sortValue(row)` supplies a key when it differs from the
displayed value), clickable rows (`onrowclick`) on a plain table with one Tab stop: ↑/↓ move
between rows, Home/End jump, Enter/Space activate, `onloadmore` footer button, `empty` as string or snippet; `data-part`
hooks on head/row/cell; `responsive="stack"` turns rows into cards below
`stackBelow` (48rem, a container query on the table's own box, so the first paint and a static render are already stacked; give the table a width from its parent) using `Column.role`
`title | detail | meta | actions | hidden` — detail cells get a `data-label`
prefix, `Column.stackLabel: false` drops it so metas join on one `·` line
and details share lines, meta values are set in `--font-numeric` with tabular figures, stacked tables use `table-layout: fixed`,
`stackActions="end"` closes every card with its actions, cells that render
nothing get `data-empty` and are hidden and skipped by the `·` separators, the `<table>`
stays a table for assistive tech), NotificationCenter (bell with unread badge,
Popover or bottom-Drawer list of NotificationItems; see below), FilterSearchBar /
FilterInput (`font="sans"` for a plain search box, `size="sm"` compact bar on `--control-height-compact`, text
floored at 16px under `pointer: coarse` so iOS does not zoom on focus,
`shape="pill"`, `surface`, `hotkey="/"` focuses the input from anywhere
outside an editable element, `showHotkey` renders the `<kbd>` hint, `grow`;
`key="cwd"` puts FilterInput in single-key mode — `value` is the bare value
instead of a `key:"value"` query, no key prefix in the box, the `placeholder`
shows while empty, and completion still runs through that field's provider).

## Layouts

PageShell (the page column: owns the inline gutter, the reading width (`size`, default
`--content-max`, `'none'` to fill) and the gap between sections; `as="main" | "article"`; a
Container or PageShell nested inside renders flush; see [layout.md](layout.md#page-shell)),
AppShell (responsive header/sidebar/main/footer — persistent
sidebar on desktop, overlay drawer on mobile, optionally resizable;
`layout="sidebar-full"` runs the sidebar the full height with the header over
the content column only, `stickySidebar` pins it to the viewport, and
`sidebarPadding="none" | "sm" | "md"` sets the aside gutter — the header and its
children are `min-width: 0` so a wide title/actions row can't widen the grid on
mobile; the mobile drawer's state is `bind:open` with `onOpenChange(open)`, and
`closeOnNavigate` (default `true`) closes it when a plain same-origin link inside
it is clicked — a router can also close it, e.g. SvelteKit
`afterNavigate(() => (navOpen = false))` with `<AppShell bind:open={navOpen}>`
to cover `goto` and back/forward; the closed mobile drawer is `visibility: hidden`, out of
the tab order and hit testing, and the page's `scroll-padding-top` follows the header height so a
focused control is never under it), NavBar (horizontal route bar — `<nav>` + `<a aria-current="page">`,
icon/emoji + label + count badge; `placement="bar"` pins it to the bottom edge
over `--z-nav` with `--safe-bottom` padding, `orientation` stacks or inlines the
glyph (inline items are equal width: below 7rem every label drops under its icon at once; a label longer than its item ends in an ellipsis), `maxWidth` centres the row; items without `href` are buttons that set a
bindable `value` / `onchange`, in a `tablist` when none are links; `center`
reserves a notch the items split around, for a raised FAB; `variant="floating"`
insets it as an elevated rounded card), NavItem
(collapses to an icon rail when the sidebar is narrow; `icon` from the
registry, `iconPath` / `iconChildren` for custom glyphs, `activeStyle="bar"`
for the inset-bar active look), MasterDetail (list + detail columns that
become two pages — one pane at a time with a sticky 44px back header (a `Button`), keeping the
list's scroll and focus — below
their own `breakpoint` (a container query on the component's box: the first paint and a static render already show one pane; give it a width from its parent), so `selected` can be driven from the URL; `gap` spaces
the columns and `divider="none"` drops the seam), Container, ReadingSurface (a reading region on its own paper; see [theming.md](theming.md#reading-paper)), Stack
(vertical), Cluster (wrapping row; `stackAt="xs|sm|md|lg"` makes it its own
query container and stacks children full-width below 18/30/40/48rem — phone
action rows without a viewport query; `size` sm/md/lg sets the default size of the
control buttons and triggers inside it — `Button`, `IconButton`, `Popover` and picker triggers,
`FileButton`, `SegmentedControl`, `SplitButton` — through context, not a variable, and a
control's own `size` still wins), AutoGrid (intrinsically responsive
columns — no media/container query needed; a child marked
`data-span="2|3|4|full"` claims that many tracks, so a primary action can sit
at 2 of 4 columns and take the whole row once the columns halve).

## Stores, actions and helpers

**Stores:** `theme`, `toasts`, `fontScale` (opt-in). **Actions:** `autoresize`.

`toasts.show(message, { tone, duration, action })` plus the `ok`/`error`/`info`
shorthands (tones `neutral|ok|info|warn|error`; `danger` aliases `error`). An `action`
(`{ label, run }`) renders a button; the toast shows a loading state while `run`
settles, then dismisses, and action toasts stay 7s instead of 4s (`duration: 0` is
sticky). Action toasts also get a × "Dismiss" button that closes them without
running the action.

`toasts.status(message, { tone, busy, detail, action, placement, duration })` is
for ongoing states (reconnecting, offline, syncing): sticky by default, one row at
every width (`[icon|spinner] message detail [action] [×]`, the message ellipsizes
first), and kept current with `toasts.update(id, patch)`, which changes the same
row in place with no animation, sound or re-announced `detail` (a countdown). While
`busy` the action shows pending instead of disabled, and the toast has no × and
ignores swipes; its action runs without dismissing it. `placement: 'top'` pins it
below `--toaster-offset-top` (clear the app header) without moving the other toasts.

```ts
const id = toasts.status('Reconnecting…', { tone: 'warn', detail: 'retry in 5s', placement: 'top',
  action: { label: 'Retry now', run: reconnect } });
toasts.update(id, { busy: true });
toasts.update(id, { tone: 'ok', message: 'Back online', busy: false, action: undefined, duration: 2500 });
```
 `Toaster` renders in the browser top layer (`popover="manual"`), so toasts
paint above an open `Modal`; the stack is capped at 28rem.
`placement` is `bottom` (default, centred), `bottom-start`, `bottom-end` or `top`;
`position` (`left` | `center` | `right`) picks the side of that edge the stack hugs.
Bottom placements sit above the `TabBar` (`--tabbar-h`) and the DataTable
selection bar (`--selectionbar-h`) with no setup; add an app's own bottom bars
with `--toaster-offset` (`:root { --toaster-offset: var(--player-h, 0px) }`),
and push a `top` stack under a fixed header with `--toaster-offset-top`.
**Helpers:** `copyToClipboard(text)` — async Clipboard API with an
insecure-context fallback; returns whether it succeeded.

## Component notes

### Container

`size` caps the column (`--content-max` by default; `size="none"` fills the parent),
`gutter` overrides the `--sp-4` inline padding (safe-area insets still win),
`align="start"` drops the centering. `fullWidth` is a *viewport* breakout for
edge-to-edge sections — inside AppShell's main column use `size="none"` instead;
`inset="<left> <right>"` keeps a `fullWidth` container clear of docked panels.
Children can bleed to the column edge with a negative `margin-inline` of the
gutter (`--sp-4`, or the `gutter` you passed).

### ResizablePanel

Inline by default: `panel` shares the row with `children` on its `side`, drag the
edge or use the arrow keys/Home/End on the separator, collapse it with the edge
chevron (the panel content stops short of the collapse control, top or bottom, so rows never
scroll under it); `width`/`minWidth`/`maxWidth` (px numbers or CSS lengths such as
`'12rem'`) and `widthKey` persist the width. In a host narrower than 40rem the
expanded panel overlays `children`, which keep the full width, collapsed or not. `mode="overlay"` turns it into a
fixed non-modal drawer (`role="dialog"`) on the viewport edge: `bind:open`,
`onclose` fires on Escape, scrim click or the edge control, `scrim={false}` drops
the dim backdrop, `fullWidthBelow="960px"` makes the drawer span the viewport (no
handle, no scrim) on small screens, and `clampToViewport` (default true) keeps a
stored width inside a shrunken window. `children` is optional in overlay mode.
`onresizestart` / `onresize(width)` / `onresizeend(width)` report the drag: start
fires on pointer-down, `onresize` once per animation frame (and per keyboard
step), `onresizeend` with the settled width on release — enough to suspend
expensive panel work only while the width is in flux. A keyboard step commits
without a start.

```svelte
<ResizablePanel mode="overlay" side="right" label="Conversation" bind:open
  width={720} minWidth={360} maxWidth="90vw" widthKey="conv-w" fullWidthBelow="960px">
  {#snippet panel()}…{/snippet}
</ResizablePanel>
```

`Scrim` (`onclose`, `hideBelow`, `z`, `label`) is the drawer's backdrop atom,
exported for custom overlays: click or Escape (document-level) calls `onclose`.
`resizeHandle` is the shared drag action behind every grip: `use:resizeHandle={{
side, min, max, step, onwidth, oncommit, onreset, onactive, measure }}` gives
any element pointer-capture + rAF-coalesced dragging, arrow/Home/End keys and
double-click reset; the width defaults to the element's parent box.

### Stacked distribution + legend

`SegmentedProgress mode="stacked"` turns the bar into one shared track whose slice
widths follow `value` (not `max`), fully filled, no gaps; a zero value collapses to
nothing. Pass a top-level `max` to show the remainder as empty track. `legend`
renders a dot + label + count per segment (`true`/`'below'` or `'inline'`), or takes
a snippet for custom rendering. In this mode the bar is `role="img"`, labelled from
the segments. `gap` (px or CSS length, default `2`) applies in segments mode, and
`tone: 'ok'` is an alias of `'success'`.

```svelte
<SegmentedProgress
  mode="stacked"
  label="Analysis"
  max={analyzedCount}
  legend
  segments={[
    { value: 412, max: 0, tone: 'ok', label: 'conforming' },
    { value: 12, max: 0, tone: 'warn', label: 'nonconforming' },
    { value: 0, max: 0, tone: 'danger', label: 'blocked' }
  ]}
/>
```

### Tinted surfaces & Callout

`Card` takes `tone="neutral" | "ok" | "warn" | "danger" | "info"` (default
`neutral`, the plain look) to tint its border and wash its background with the
semantic hue. A neutral card has no visible frame: it stands off the page by
its surface shade (`surface` base / raised / sunken), and its edge stays as a
transparent 1px box so switching it on never shifts layout. Pass
`border="solid"` (or `dashed`) for an outlined card, for example one that
floats over content; `border="none"` drops the edge box. Toned cards keep a
solid tinted frame unless `border` says otherwise. `Callout` builds on it for inline messages: leading glyph (auto
per tone, or `icon`), optional `title`, body, right-aligned `actions` snippet,
`dismissible` + `ondismiss`, and `busy` to show a Spinner while work runs. It
is a live region — `role="status"`, or `role="alert"` when `tone="danger"`.

```svelte
<Callout tone="danger" title="Search failed" dismissible ondismiss={clear}>
  The provider returned 503.
  {#snippet actions()}<Button size="sm" onclick={retry}>Retry</Button>{/snippet}
</Callout>
```

### Modal, ConfirmModal & Pagination

`Modal` opens on mount by default; pass `bind:open` instead to keep it mounted
and drive `showModal()`/`close()` from state (closing writes `open = false`).
`tone="danger" | "warn" | "info"` adds a title glyph and a 3px top border;
`busy` makes the body inert, shows a spinner by the title and disables Escape,
backdrop and the close button. The `footer` snippet is a right-aligned flex row
(`justify-content: flex-end; gap: var(--sp-2)`); `footerFill` stretches its
children instead, for a footer that is one layout wrapper rather than a short
row of buttons.

`ConfirmModal` wraps it as a yes/no dialog: `title`, `message` (or `children`),
`confirmLabel`/`cancelLabel`, `tone="primary" | "danger" | "warn"`, `busy`,
`onconfirm`, `oncancel`. An async `onconfirm` keeps the dialog busy until it
settles, closes only on success and shows a rejection's message (`role="alert"`)
under the body. Pass `tone="danger"` for every destructive confirm (delete,
remove, revoke): the confirm button is then filled with `--danger` (`Button
variant="primary" tone="danger"`, ink `--text-on-danger`) instead of the accent.
The kit does not guess the tone from the label. `Button` accepts `tone="danger"` as an alias of
`variant="danger"` so the tone axis works alone.

```svelte
<ConfirmModal bind:open title="Delete library?" tone="danger" confirmLabel="Delete"
  onconfirm={() => api.deleteLibrary(id)} />
```

`Pagination` renders `<nav aria-label>` with prev/next IconButtons, numbered
pages (`aria-current="page"`), ellipses and an optional `showRange` readout.
Page mode: `bind:page` + `pageCount`. Offset mode: `bind:offset` + `limit` +
`total` (page and count are derived, `offset` is written back). `onchange(page)`,
`siblings` (1), `showEdges` (true), `size="sm" | "md"`, `label`. Under 24rem of
container width it collapses to prev / "3 / 12" / next. In a flex row it takes
the width of its page numbers and shrinks to the compact form; `grow` fills the
row.

```svelte
<Pagination bind:offset limit={20} total={412} showRange onchange={load} />
```

### SectionHeader, Card header/footer, KeyValue, LoadMore

`SectionHeader` is the one "title + meta + right-aligned actions" row:
`title` (or `label`), `level` 1–4 (default 2), `size`, `subtitle`, `icon`,
`count` (faint tabular figure after the title), `tone`, `hue` (0–360 swatch
chip), `uppercase` (eyebrow group label), `divider`, `sticky` (pins at
`--sticky-offset` / `--header-h` and publishes `--section-header-h` on its
parent), `collapsible` + `bind:open` (title becomes a disclosure button with
`aria-expanded`; `children` stay in the DOM while collapsed as
`hidden="until-found"`, so Ctrl+F and `#fragment` links open them; `onchange`
reports each toggle; `lazy` renders `children` only after the first open),
`actions` snippet.
`variant="group"` is the non-wrapping list-group row: `lead` snippet (dot /
badge) · title · `count` · flexible 1px rule · `actions` (sort menu, eye toggle).

`Card` takes `header` / `footer` snippets rendered outside the padded body
(behind a divider on outlined and toned cards, spacing alone otherwise), `title` / `subtitle` / `actions` sugar that renders a
`SectionHeader` in the header slot, and `gap` to stack children as a flex
column. A Card without any of these is a plain padded box.

`KeyValue` renders `rows: { label, value: string | number | Snippet, mono?,
tone?, hint? }[]` as a semantic `<dl>` grid; `columns` 1 | 2, `dense`, `align`
start | end. Labels wrap at 40% of the width instead of squeezing values; with
`columns={2}` each pair flows into em-sized columns, so the list folds to one pair
per row in a narrow box or under enlarged text. `LoadMore` is the tri-state list footer: `state` idle | loading |
error | done, `onload`, `label`, `loadingLabel`, `errorLabel`, `retryLabel`,
`doneLabel`, `pill` for the compact "load older" chip.

```svelte
<Card title="Recent sessions" subtitle="last 24h">
  {#snippet actions()}<Link href="/sessions">View all</Link>{/snippet}
  <KeyValue rows={[{ label: 'Running', value: 3, tone: 'ok' }, { label: 'Host', value: 'sakura', mono: true }]} />
  {#snippet footer()}<LoadMore state={more} onload={loadMore} />{/snippet}
</Card>

<SectionHeader label="Blocked" count={4} uppercase hue={12} collapsible bind:open>
  …group rows…
</SectionHeader>
```

### InputGroup

One visual unit: `[leading] field [trailing]` with a single border, radius,
background and focus ring. The field (`Input` or `Textarea`, optionally wrapped
by the consumer) keeps its own border and spans the whole group width; the
`leading`/`trailing` snippets are overlaid inside it and the field pads its
text past them. This is a hard constraint, not a look: Firefox Android zooms to
the focused element's rect, so a field laid out beside its buttons zooms the
page. Adornment widths are measured with a `ResizeObserver` and applied as the
field's inline padding, so a trailing label that changes
(`Send (42s)`) never runs under the text.

The adornments sit flush inside the field's padding as ghost/primary controls,
no dividers: pick a control one step below the group (`size="sm"`/`box="sm"` in
an `md` group, `box="xs"` in `sm`, `box="lg"` in `lg`). `align="end"` (default)
pins them to the bottom edge as a textarea grows. A square control (`box`,
`iconOnly`) drops its fixed box and stretches square to the slot height, so its
glyph centres on the field; `align="center"` is for a
single-line `Input`. `size` sm/md/lg, `disabled` and `error` flow to the field
through context (a `size`/`invalid`/`disabled` set on the field still wins).
`Textarea` keeps `autoresize`, `maxHeight` and `resize="top"` (the grip is
clipped to the space between the adornments). Once a `Textarea` needs more
than one row (content, `rows`, or a dragged floor; a wrapping placeholder does
not count, it stays on one clipped line) the adornments move into a
bar under the text: every line then runs the full width with the normal
padding, the textarea's box (and its scrollbar) ends above the controls, and
the bar continues the field's border, the controls still flush against its
bottom and side edges. The textarea measures that in the
single-line layout, so the switch cannot flip back and forth; the single-line
look is untouched. Tab order is leading → field → trailing; the group shows
the focus ring around the whole unit.

```svelte
<InputGroup>
  {#snippet leading()}<FileButton iconOnly label="Attach" variant="ghost" box="sm" {onfiles} />{/snippet}
  <Textarea bind:value autoresize rows={1} resize="top" maxHeight="40vh" aria-label="Message" />
  {#snippet trailing()}<Button variant="primary" size="sm" onclick={send}>Send</Button>{/snippet}
</InputGroup>
```

`Composer` is built on it: attachments above, `FileButton` leading, the send
button trailing, `resize="top"` opt-in.

### AttachmentList

`AttachmentList` renders `files` (`File` or `{ name, size?, type?, url? }`)
as removable mono chips with the formatted size. It sets `container-type:
inline-size` on itself: at 30rem or narrower every file collapses to a square
tile (a file glyph, or the image's thumbnail — an object URL for a `File`,
`url` for a plain attachment). Tapping a tile opens a `Popover` with the full
wrapping name, the size and a Remove button, so four screenshots take one row
on a phone instead of four. `tiles` forces the tile mode (`false` forces
chips); `removeLabel` names the popover button. Both variants are in the DOM
and the container query displays one; the hidden one is `display: none`, so
it is neither focusable nor announced. `Composer` inherits the behaviour.
Chips show a small thumbnail before an image's name and clip it in the middle
(the last 12 characters stay, so look-alike screenshot names remain telling).
`numbered` shows each file's 1-based position on the chip and the tile,
matching `[#N]` markers written in a prompt. `onopen(index)` makes the chip name a button and adds a
larger preview (images) plus an `openLabel` ("Open") action to the tile
popover; Remove stays separate.

```svelte
<AttachmentList files={attachments} onremove={(i) => (attachments = attachments.toSpliced(i, 1))} />
<AttachmentList tiles files={[{ name: 'cover.png', size: 1024, type: 'image/png', url }]} />
<AttachmentList numbered files={attachments} onopen={(i) => preview(attachments[i])} />
<AttachmentList files={attachments} progress={(f) => uploads.get(f)} onretry={(i) => send(attachments[i])} />
```

### NotificationCenter and NotificationItem

`NotificationCenter` is a bell (`--box-md`, the same square in Popover and Drawer mode) with the unread count (hidden at 0,
`99+` past the cap, the exact number in the accessible name). It opens a
`Popover` on fine pointers and a bottom `Drawer` on coarse pointers or under 40rem
(`sheet="auto"`; `true` / `false` force one). The panel is a dialog: header with
the title, the count and Mark all read, optional `filters` (All / Unread / Needs
action), the items grouped by day, `EmptyState` (or the `empty` snippet) when
there is nothing, `LoadMore` while `hasMore`, and a `footer` snippet.
`bell={false}` drops the bell: the app opens the panel with `bind:open` (from a
menu row, a shortcut) and it shows as a right-side `Drawer`, or the bottom sheet
where `sheet` applies; closing returns focus to the element that had it on open.

Opening the panel marks nothing read. The parent decides: `onvisible(id)` reports
each unread item that scrolls into view (once per open), `onread(id)` reports an
unread item the user opened, `onreadall()` the header button. `markAll={false}`
hides that button and `headerAction={{ icon, label, onclick, disabled }}` adds an
icon action after it, e.g. a clear-all trash button. `tabs` (Tabs items: `id`, `label`,
`count`) puts a tab strip under the header, with `bind:tab` and `ontabchange(id)`: the
parent swaps `items`, `emptyTitle`, `headerAction` and `hasMore` per tab, the counts
sit on the tabs instead of beside the title, and `unread` carries the bell's total. `unread` overrides
the count taken from `items`; `dot` marks the bell while that count is 0 (`dotLabel`, "Unread" by
default, joins its name), for news that needs no number. ↑ / ↓ / Home / End move between items, Enter opens
one, Tab reaches its actions, Escape closes and returns focus to the bell. When the row that holds focus
goes away (answered, dismissed), focus moves to the next row, else the previous one, else the list.
Day headings and relative times follow [`setLabels`](accessibility.md#translating-built-in-labels). When
the count rises the bell wiggles (`attention`, skipped under reduced motion) and
`chime` plays the `notify` sound if sounds are on.

`onaction(itemId, actionId)` may return a promise: the button shows a spinner and
the other actions are disabled until it settles or the item's `state` / `actions`
change, so a double tap fires once. On touch the actions, the confirm pair and Show more are
44px high boxes, the buttons 12px apart. An item with `href` is a link as a whole: it gets a trailing chevron, the
pointer cursor and a pressed background. Set `state` ("Approved on phone") to resolve
an item: it turns muted, shows the label and drops its actions.

`compact` makes low rows: the title with its time in one line, the text in one line with the actions beside it as text
links, no arrow. Text that does not fit is cut, so leave out actions that must not be pressed before it is read. An item's
`group` lists it under that heading instead of its day; put grouped items first. `fixed` leaves out its dismiss button.

```svelte
<NotificationCenter
  {items}
  {loading}
  hasMore={cursor !== null}
  filters
  onaction={(id, action) => api.act(id, action)}
  onvisible={(id) => api.markRead(id)}
  onreadall={() => api.markAllRead()}
  onloadmore={loadOlder}
>
  {#snippet footer()}<Button size="sm" variant="ghost" href="/settings/notifications">Notification settings</Button>{/snippet}
</NotificationCenter>

<!-- no bell: open it from an account menu -->
<Menu label="Account" items={[{ label: 'Notifications', icon: 'bell', onselect: () => (inboxOpen = true) }]}>
  {#snippet trigger()}<Icon name="user" />{/snippet}
</Menu>
<NotificationCenter bell={false} bind:open={inboxOpen} {items} />

<!-- clear all instead of mark all read -->
<NotificationCenter
  {items}
  markAll={false}
  headerAction={{ icon: 'trash', label: 'Clear all', disabled: !items.length, onclick: () => api.clearAll() }}
/>

<!-- two lists in one panel -->
<NotificationCenter
  tabs={[{ id: 'waiting', label: 'Waiting', count: waiting.length || undefined }, { id: 'news', label: 'News', count: unreadNews || undefined }]}
  bind:tab
  items={tab === 'waiting' ? waiting : news}
  unread={waiting.length + unreadNews}
  emptyTitle={tab === 'waiting' ? 'Nothing is waiting for you' : 'No news'}
/>

<!-- the same row in a full-page inbox -->
<ul>
  {#each items as n (n.id)}
    <NotificationItem as="li" {...n} onaction={(a) => api.act(n.id, a)} onopen={() => goto(n.href)} />
  {/each}
</ul>
```

### ConversationPanel, ConversationFeed, StatusBar

`ConversationPanel` is the chat column: `header`, the feed as `children`
(flexes), `status`, `composer`, filling its parent with token borders between
the rows. `ConversationFeed` (generic `<T>`) takes `items`, `key(item)` and an
`item(item, index)` snippet; `empty` renders when there is nothing. It sticks
to the bottom while the user is within 80px of it (`follow`, default true),
holds the viewport still when older items are prepended, and shows a
`jumpLabel` pill ("Jump to latest") when new items land while scrolled up.
`loadMore` idle | loading | error | done renders a `LoadMore` pill at the top
that calls `onloadmore`; `scrollToBottom(behavior?)` is exported on the
instance. `StatusBar` is the thin live row under the feed: `tone` idle |
busy (Spinner) | ok | warn | error, `label` or `children`, `trailing`.

`renderMarkdown(src, { tables?, autolink?, highlight? })` turns chat markdown
into HTML for `Prose`: everything is escaped first, then headings, emphasis,
inline/fenced code, lists, blockquotes, rules, GFM tables and links with safe
schemes only (`javascript:`/`data:` stay text). Bare URLs autolink in the same
pass as links and code, and a fenced block renders only on its own lines (a
mid-line fence stays text), so markdown can never reach an attribute. `highlight(code, lang)` is an
optional hook returning safe HTML for fenced blocks; `stripAnsi` and
`escapeHtml` are exported too. `renderTrustedMarkdown` returns the same HTML as
`TrustedHTML` when the browser has Trusted Types (see
[Untrusted HTML, Trusted Types and CSP](#untrusted-html-trusted-types-and-csp)). `ChatBubble` takes `markdown` directly, plus
`timestamp` (after the role pill) and a `footer` snippet. `Composer` takes
`toolbarStart` / `toolbarEnd`: either one moves attach and send into a row
under the field, start slot left, end slot then send right. While `busy` the
field stays focused (readonly); pasted and dropped files attach only when an
attach control exists, the composer is idle, and the file matches `accept`.

```svelte
<ConversationPanel>
  {#snippet header()}<Text weight="medium">Session</Text>{/snippet}
  <ConversationFeed bind:this={feed} items={msgs} key={(m) => m.id} loadMore={more} onloadmore={loadOlder}>
    {#snippet item(m)}
      <ChatBubble role={m.role} timestamp={m.at} markdown={m.text}>
        {#snippet footer()}<span>{m.ms}ms</span>{/snippet}
      </ChatBubble>
    {/snippet}
  </ConversationFeed>
  {#snippet status()}<StatusBar tone={busy ? 'busy' : 'ok'} label={busy ? 'Working…' : 'Listening'} />{/snippet}
  {#snippet composer()}
    <Composer onsubmit={send}>
      {#snippet toolbarStart()}<Toggle pressed={pick} onclick={togglePick}>⌖ Pick</Toggle>{/snippet}
    </Composer>
  {/snippet}
</ConversationPanel>
```

### Artwork

`Artwork` is the one cover/thumbnail tile: `src` + `alt` (required) render a
lazy, async-decoded `<img>`; a missing or failing source swaps to a gradient
seeded from `seed` (default `alt`) with `fallback` initials | icon | none.
`aspect` ('1/1', '2/3', '16/9' or any ratio), `size` (width), `radius`
sm | md | lg | pill, `fit` cover | contain, `hover` for tappable tiles,
`status` snippet overlaid bottom-right, `onerror`. `artworkGradient(seed)`,
`artworkHue(seed)` and `initials(text)` are exported for non-component use.
Initials are solid `--text` (at least 4.5:1 on every seed in the built-in
themes), stepped on the type scale by tile width (`--fs-xs` up to `--fs-2xl`
from 8rem), and hidden on tiles narrower than 1.75rem.

```svelte
<Artwork src={album.cover} alt={album.title} aspect="1/1" size="9rem" hover>
  {#snippet status()}<Dot status="active" ring />{/snippet}
</Artwork>
```

### Avatar

`Avatar` is the initials/glyph identity mark for people and accounts. `name`
gives the initial (first grapheme, so emoji and flags stay whole) and the
`aria-label`; `glyph` shows an emoji or character instead. The fill hue is
hashed from `seed` (default `name`) — the same hash as Artwork — or set with
`hue`; `tone` accent | neutral | none swaps the hash for a fixed palette (`none`
is for a bare emoji). The hue snaps to the nearest of twelve 30° steps, each a
theme token pair (`--id-0-fill`/`--id-0-text` … `--id-11-*`) that clears 4.5:1
on every bundled theme. `size` xs | sm | md | lg (1.25–2.5rem) or a pixel number, `shape` circle |
square, `decorative` drops it from the accessibility tree when the row already
names the person (otherwise `role="img"`), `status` overlays a Dot on the
top-right corner, ringed with `--bg-elevated`.
`avatarInitial(name)` and `avatarHue(seed)` are exported.

```svelte
<Avatar name={user.name} size={26} decorative />
<Avatar name="work" glyph="🐙" shape="square" size={16} tone="none" />
<Avatar name={me} tone="accent" size="sm">
  {#snippet status()}<Dot status="dead" />{/snippet}
</Avatar>
```

### GlyphStack

`GlyphStack` lays out up to four small glyphs (a pin, a status dot, an entity
tag, an avatar) as an inline run, and folds them into one 2×2 grid of 1rem
cells with a 1px gap when the row is tight — the four slots plus three gaps
a phone-width title cannot spare. `stack` never | always | auto (default);
`auto` measures the nearest query container (any `.cq`, an AppShell region,
or the ancestor whose `container-name` is `container`) and folds below
`stackBelow` (default `30rem`, like the `.cq-*` utilities). Pass `items` as
`{ inline, stacked? }` pairs (snippets or strings) so a glyph can swap to a
compact variant in the grid — a full `Badge` inline, a tinted initial tile
stacked — or render free-form `children`, where each direct child is a cell.
The grid is visual only: DOM order, tab order and reading order are those of
the inline run. The inline gap is `--sp-1`.

Folded cells are 1rem — hard to hit on touch. `expand` none | tap | slide
(default `none`, `items` only, active while stacked) makes a press open the
four glyphs as big tiles in a top-layer panel over the stack. `tap` opens it
on click and keeps it open, so the star can be clicked, a status dot hovered
and a badge read (dismiss by pressing outside or Escape); keyboard activation
still goes straight to the cell. `slide` opens it on press: drag toward a
corner to arm that tile and release to fire it — the item's `action`, else a
click on the tile's first control. The panel closes after firing unless that
opened a nested popover; a release in place, or on a tile with nothing to
fire, leaves it open as in `tap`. An item's `expanded` snippet replaces
`inline` in its tile; tiles are at least 3rem, their content zoomed 1.75×;
`expandLabel` names the panel.

```svelte
<GlyphStack stackBelow="34rem" items={[
  { inline: pin },
  { inline: dot },
  { inline: machine, stacked: machineTile },
  { inline: avatar }
]} />

<GlyphStack stack="always" expand="slide" items={[
  { inline: pin, action: togglePin },
  { inline: dot },
  { inline: machine, stacked: machineTile },
  { inline: avatar }
]} />
```

### RadialMenu

`RadialMenu` is a round FAB that opens its `items` (the same `MenuItem` type
`Menu` takes: `label`, `icon`, `onselect`, `danger`, `disabled`, `pressed`,
`keepOpen`, `attrs`) as round icon-over-label petals on an arc around it, over
a `Scrim` (`scrim={false}` drops it; a click outside still closes). `arc`
`{ from, to }` is in degrees, 0 = right, counter-clockwise; the default
`{ from: 200, to: -20 }` is an upward fan. Petals sit at equal angles at
`radius` (default `8.5rem`) and are `petalSize` wide
(default `3.5rem`, never under `--touch-target`).
The panel lives in the top layer, so it escapes `overflow: hidden` parents and
a fixed bottom bar; the radius shrinks, and then the fan shifts, to keep every
petal inside the viewport and its safe-area insets. `status` renders a line
centred above the arc.

The default trigger is a 3.75rem circle with a 2px ring
in `tone` (default `accent`) that swaps `icon` for `closeIcon` while open and
shows an optional `caption` (string or snippet); `trigger` replaces its content
and receives `{ open }`. `open` is bindable, with `onopen` / `onclose`; rest
props land on the trigger. Tap toggles; press-and-slide (press the FAB, drag
over a petal, release) fires the petal under the finger, sharing the gesture
helper with `GlyphStack expand="slide"`. The trigger carries `aria-haspopup`,
`aria-expanded` and `aria-controls`; petals are `menuitem`s with a roving
tabindex. Opening from the keyboard focuses the first enabled petal; ←/→ walk
the arc in screen order, ↓/↑ in item order, Home/End jump to the ends,
Enter/Space fire and close, Escape or Tab close and return focus to the
trigger. Under `prefers-reduced-motion` petals appear without the staggered
scale-in.

```svelte
<RadialMenu label="Bot" {items} caption="● bot" tone="ok">
  {#snippet status()}● Armed · explore · in world{/snippet}
</RadialMenu>
```

### ButtonGroup

`ButtonGroup` joins its child `Button`s into one control: one outer radius,
square inner corners and a single 1px divider between neighbours (two filled
primaries get an on-accent divider). Each segment keeps its own `variant`,
`tone`, `disabled` and `loading`, and its own tab stop: it is a `role="group"`
named by `label`, not a roving radio like `SegmentedControl`. `size`, `control`
and `collapseLabels` are defaults the segments read through context; a
segment's own prop wins. By default (`collapseLabels="auto"`) a group that no
longer fits drops to its icons when every segment has one beside a
`<span data-label>` (the hidden text stays the accessible name), and stacks its
segments otherwise; the labels come back once there is room.
`collapseLabels="mobile" | "container"` hides the label text at a fixed width
instead, below a 40rem viewport or a 30rem query container (as
`Button collapseLabel`), and `"never"` keeps the labels and cuts them. Segments
are direct children.

```svelte
<ButtonGroup label="Draft actions" size="sm" collapseLabels="container">
  <Button variant="primary" onclick={launch}><Icon name="play" /><span data-label>Launch</span></Button>
  <Button onclick={edit}><Icon name="edit" /><span data-label>Edit</span></Button>
  <Button variant="danger" onclick={discard}><Icon name="trash" /><span data-label>Discard</span></Button>
</ButtonGroup>
```

### ToggleGroup

`ToggleGroup` is a `role="group"` named by `label` holding one `Toggle` per item:
`items: { value, label, icon?, tone?, disabled? }[]`, `bind:value` (the pressed
values, in `items` order), `onchange(value, item)`. Each option switches on its own
with `aria-pressed` and its own `tone`, for quick actions or filters; one choice out
of many is `SegmentedControl`, and a checkable list in a popover is `Menu` with
`pressed` items. Options share the width equally (`equal={false}` keeps intrinsic
widths and wraps); `size` (`sm` | `md`), `pill`, `disabled` apply to every chip.
The chips set their own padding and the group restates it one class higher, so an
app reset such as `.panel .row button { padding: 0 }` cannot leave labels flush
against the border. Still, prefer not zeroing `button` padding globally: raw buttons
and `bare` triggers have nothing to put it back.

```svelte
<ToggleGroup label="Quick actions" bind:value items={[
  { value: 'merge', label: 'Ready to merge', icon: 'git-merge', tone: 'ok' },
  { value: 'hold', label: 'Hold', icon: 'pause', tone: 'warn' }
]} />
```

### SplitButton

`SplitButton` fuses a primary action with a narrow caret that opens a `Menu`:
one outer radius, square inner corners, a 1px divider, two tab stops. The
primary takes `onclick`, `type` (submit inside a form) and `loading`; the caret
takes `label` (its accessible name), `items`, `placement` and the `Menu`
panel props (`tag`, `panelClass`, `panelStyle`, `gap`, `open`, `onopen`,
`onclose`). `primaryProps` sets attributes on the primary segment itself
(`title`, `aria-describedby`, `data-*` — a disabled-with-reason tooltip), while
rest props stay on the root box; the props SplitButton owns are applied after it,
so the fused chrome cannot be clobbered.
`variant` (default | primary | ghost | danger), `size` and `control` apply to both
segments and match `Button` heights; `disabled` turns off the whole control,
`menuDisabled` only the caret. `caret="half"` narrows the caret to half the
control height so it reads as secondary. `ghost` drops the fill and the
divider, for an action that is idle until its input has content (switch it to
`primary` then). ArrowDown on the primary opens the menu.

```svelte
<SplitButton variant="primary" label="Send options" {items} onclick={send}>Send</SplitButton>
```

### SortableList

`SortableList` reorders a list the consumer owns. Pass `items` and a `key`, render
each row's content with the `row` snippet; the kit draws the grip, the ordinal
(`numbered`) and the ↑/↓ arrows (`arrows`, on by default) around it. `onreorder(keys,
{ key, from, to })` fires on a drop or an arrow press with the full new key order.
The list shows that order at once and keeps it until `items` changes; if the
consumer never adopts it, it falls back to `items` after `revertAfter` ms
(3000). `canMove(key, to)` vetoes a target; `locked(item)` removes the grip and
disables the arrows. `selected` (bindable) + `onselect` turn the row body into a
button with an accent tint and a 2px inset bar on the selected row; put row
actions in the `trailing` snippet so they stay outside that button.

Drag runs on Pointer Events, so it works on touch. The grip has `touch-action:
none`; `handle="row"` drags from anywhere on the row, and touch then starts
after a 250 ms long-press so the list still scrolls. The lifted row casts
`--shadow-md` over a dashed slot, and the nearest scroll container scrolls at
its edges. On the keyboard the grip is a "Reorder {name}" button: Space/Enter
grabs, ↑/↓ moves, Home/End jumps, Space/Enter drops, Escape restores.
Alt+↑/↓ moves the focused row in one step. A polite live region announces each
step; override any string through `messages` (defaults in
`SORTABLE_LIST_MESSAGES`). `size` is `sm` (1.875rem rows) or `md` (2.25rem); on
touch screens rows grow to the 44px touch target and the ↑/↓ arrows space out so
their hit areas never overlap.

A `cover` snippet (a music queue, a playlist) puts artwork where the grip was and
makes it the row's one control: the "Reorder {name}" button covers the artwork,
drags from it (touch at once) and takes the same keyboard grab. The ↑/↓ arrows
default to off with a cover (`arrows` brings them back); leave out `onselect` so the
title stays plain text. The cover is 2.5rem (`sm`: 2rem) and 44px on touch screens;
a locked row keeps its artwork without the button. Render an `Artwork` with
`alt=""`: the button already names the row.

```svelte
<SortableList items={queue} key={(t) => t.id} name={(t) => t.title} label="Up next" onreorder={reorder}>
	{#snippet cover(t)}<Artwork alt="" src={t.art} seed={t.album} />{/snippet}
	{#snippet row(t)}<Text truncate>{t.title}</Text>{/snippet}
</SortableList>
```

```svelte
<SortableList
	items={rares}
	key={(r) => r.id}
	name={(r) => r.name}
	label="Rare hunt order"
	numbered
	size="sm"
	bind:selected
	onreorder={(keys) => send({ rare_order: keys })}
>
	{#snippet row(r)}<span>{r.name}</span><span>{r.dist}</span>{/snippet}
</SortableList>
```

### Mobile: TabBar, SwipeRow, PullToRefresh

`TabBar` is a phone bottom tab bar: `items: { id, label, icon?, href?, badge?,
controls?, haspopup?, expanded? }[]`, `bind:value` (the selected `id`),
`onselect(id, item)`. When no item has an `href` the bar is a `tablist` with roving
focus (←/→/Home/End). Otherwise it is a `<nav>` of links with `aria-current="page"`,
and an item without `href` is a plain `<button>` in the Tab order, for a "More"
sheet: it never becomes current, every press calls `onselect`, `haspopup`,
`expanded` and `controls` become its `aria-*`, and it takes the current colour
while `expanded`. No tab roles are emitted in that mode.

```svelte
<TabBar value={page} items={[
  { id: 'home', label: 'Home', icon: 'home', href: '/' },
  { id: 'more', label: 'More', icon: 'menu', haspopup: 'dialog', expanded: sheetOpen }
]} onselect={(id) => id === 'more' && (sheetOpen = true)} />
```

The bar is fixed to the bottom with `env(safe-area-inset-bottom)`
(`placement="inline"` flows with the page) and, while mounted as a bar, publishes its
height as `--tabbar-h` on `<html>`, so content clears it with
`padding-bottom: var(--tabbar-h)`. A CSS default computed from `--nav-h` and the
safe-area inset holds the value from the first frame (server-rendered pages
included) until the bar is measured. Hide the bar by not rendering it (or with
`placement="inline"`), not with `display: none`, or the default keeps the padding. Targets are at least 48px; numeric badges cap at `99+`.

`SwipeRow` wraps a list row with one action per side: `leadingAction` on a rightward
swipe, `trailingAction` on a leftward one, each `{ label, icon?, tone?, onaction }`
(or `leading` / `trailing` snippets receiving the action and an `armed` flag).
Releasing past `threshold` (0.35 of the width) fires `onaction`. Drags that are more
vertical than horizontal are left to the scroller (`touch-action: pan-y`). The same
actions are visually hidden buttons for keyboard and screen-reader users.

`PullToRefresh` is a scroll container with pull-down-to-refresh for touch and pen.
`onrefresh` returns a promise; the Spinner holds and the container is `aria-busy`
with `label` ("Refreshing…") announced politely until it settles. It starts only at
`scrollTop === 0`, fires once past `threshold` (72px), and contains overscroll so the
browser's own pull does not fight it. Keep a visible refresh control for mouse users.

### Player: SeekSlider, VolumeSlider, TimeDisplay

`SeekSlider` is a media scrubber: `bind:value` (seconds), `max` (duration;
`null`/`Infinity`/`0` = live, track disabled), `buffered` (`[start, end][]` drawn
as a muted fill), `step` (5 s arrows), `bigStep` (10 % PageUp/Down), `size="sm" | "md"`,
`formatTime`, `previewSnippet(time)` for a thumbnail in the hover tooltip. `oninput`
fires while dragging and never seeks; `onchange` fires once per release or keyboard
step, so seek the player only there. `onscrubstart`/`onscrubend` bracket a drag. The
hit slab is `--touch-target-compact` tall on coarse pointers while the track stays
3–4 px, and horizontal scrubbing never scrolls the page. `aria-valuetext` reads
"1:02 of 23:45".

`VolumeSlider` pairs a mute toggle (glyph follows the level) with a short slider:
`bind:value` (0–1), `bind:muted`, `orientation="vertical"`, `step` (5 %, also the
wheel notch), `onchange`/`oninput`/`onmutechange`. Changing the level unmutes.
`hideOnTouch` (default) hides the slider, not the mute button, on touch screens.
`muteBox` (`xs`–`lg`, default `sm`) sizes the mute button to match the transport
buttons around it. The slider's hit area is at least `--hit-target` (24 px) tall,
`--touch-target-compact` on coarse pointers, while the track stays 3–4 px.

`TimeDisplay` renders "1:02 / 23:45" in tabular numbers; clicking toggles
`bind:remaining`. The toggle is as tall as a control of its `size` (`sm`: `--control-height-compact`,
`md`: `--control-height-default`), so it lines up with `box="sm"` / `box="md"` transport buttons. `formatMediaTime`, `describeMediaTime` and `isLiveDuration` are
exported for custom readouts.

### Syntax highlighting (CodeBlock)

The kit ships **no** highlighter — that keeps it zero-dep and avoids shipping a
big grammar bundle to every consumer. `CodeBlock` renders the chrome (language
label, copy, line numbers, wrap, scroll) and takes code three ways: plain
`code`, a `highlight={(code, lang) => htmlString}` callback, or pre-rendered
`html`. Pick a highlighter per app:

- **highlight.js** — class-based output (`hljs-*`). Recommended for this kit:
  those classes are already mapped to the `--syn-*` theme tokens (in `app.css`),
  so highlighted code re-themes with every theme for free. Import only the
  languages you need to keep it lean.
- **Prism** — also class-based (`token.*`), mapped the same way. Similar fit.
- **Shiki** — VS Code-grade accuracy, but it emits *inline colors* from a fixed
  theme, so it won't follow your themes out of the box. Use its
  `css-variables` theme and map `--shiki-*` to your `--syn-*` tokens if you want
  it themed. Best when you want exact editor fidelity over theme-following.

```svelte
<script>
  import hljs from 'highlight.js/lib/core';
  import ts from 'highlight.js/lib/languages/typescript';
  hljs.registerLanguage('typescript', ts);
  const hl = (code, lang) => hljs.highlight(code, { language: lang ?? 'typescript' }).value;
</script>
<CodeBlock {code} lang="typescript" highlight={hl} showLineNumbers />
```

`html` and the `highlight` return value are rendered as-is, like `Prose` `html`:
they MUST be trusted or sanitized. highlight.js and Prism escape the code they
highlight; anything else needs `sanitize` (below).

### Untrusted HTML, Trusted Types and CSP

tsumikit does not sanitize `Prose` `html`, `CodeBlock` `html` or `CodeBlock`
`highlight` output by default. For server, LLM or user HTML, set `sanitize`:

- `sanitize` (or `sanitize={{ sanitizer }}`) calls `Element.setHTML(html, { sanitizer })`
  where the Sanitizer API exists; omit `sanitizer` for the browser's safe default.
- `sanitize={{ fallback }}` is used where `setHTML` is missing: `fallback(html)` returns the
  markup to insert, e.g. DOMPurify's `sanitize`. tsumikit bundles no sanitizer.
- With neither available, the markup is shown as plain text, never parsed.
- Sanitization runs in the browser only: SSR renders an empty container that fills on
  hydration.

```svelte
<script>
  import DOMPurify from 'dompurify';
</script>
<Prose html={llmHtml} sanitize={{ fallback: (h) => DOMPurify.sanitize(h) }} />
```

Under `Content-Security-Policy: require-trusted-types-for 'script'` the HTML props also
accept `TrustedHTML`; a plain string throws at the sink. The kit is ready for it:

- `Icon` renders its glyphs as SVG elements, with no HTML sink.
- `ChatBubble` `markdown` and `renderTrustedMarkdown` go through one policy named `tsumikit`
  (`TRUSTED_TYPES_POLICY`), created on first use. Allow it next to Svelte's own:
  `trusted-types tsumikit svelte-trusted-html`. The policy only wraps HTML the kit builds
  by escaping first; a `highlight` hook's output is trusted as-is.
- Your own `html` must arrive as `TrustedHTML` from your policy (DOMPurify:
  `RETURN_TRUSTED_TYPE: true`). `sanitize` with `setHTML` needs no policy.

`THEME_PREPAINT_HASH` and `FX_PREPAINT_HASH` are the `sha256-…` CSP sources for the two
prepaint scripts, for `script-src` without `'unsafe-inline'`. A hash matches only when the
script is the whole body of its own `<script>`, so inline them in separate tags. The
`{@html '<script>…'}` snippet works through SSR output; a client-only render inserts it
through `innerHTML`, which neither runs scripts nor passes Trusted Types.

```ts
import { FX_PREPAINT_HASH, THEME_PREPAINT_HASH } from '@dorsk/tsumikit';
const scriptSrc = `script-src 'self' '${THEME_PREPAINT_HASH}' '${FX_PREPAINT_HASH}'`;
```

The hashes change whenever the theme, look or effect registries do; read them from the
installed version rather than copying the values.
