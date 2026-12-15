# Accessibility and platform features

[Back to the README](../README.md)

## Baseline

- Every interactive atom spreads `...rest`, so `id`, `aria-*`, `title`,
  `disabled` and native events pass through.
- Visible `:focus-visible` rings; ARIA patterns implemented for switch, menu
  (`role=menu` + roving focus), tabs (`tablist` + arrow keys; a TabBar that
  holds any link is a `nav` of links and plain buttons with no tab roles),
  pressed-toggle groups (`role=group` of `aria-pressed` buttons), radiogroup,
  toolbar (`role=toolbar` + roving tabindex), clickable DataTable rows (plain
  table, roving tabindex + ↑/↓/Home/End), dialog; busy controls use
  `aria-disabled` + `aria-busy` so focus is never dropped; polite live region for
  toasts; `.sr-only`.
- Mobile-first: one `min-width: 640px` breakpoint, bottom-sheet→centered-modal,
  safe-area insets, 16px-min inputs (no iOS zoom).
- A verified color-blind-safe theme (Okabe-Ito); meaning never relies on hue
  alone (icons + text accompany every status color).

## Translating built-in labels

Labels you pass as props (`label`, `closeLabel`, `actionLabel`…) are yours to translate. The
strings the kit renders without a prop (Pagination's "Next page", Modal's "Close dialog",
Carousel's "Slide 2", Timestamp's mode names, resize handles…) come from one labels object with
English defaults. Call `setLabels` once at app start; every key is optional and typed in
`KitLabels` (the defaults are `DEFAULT_LABELS`). A value is a string or a function returning one,
read on every render, so message functions follow the locale. Keys like `page`, `slide`,
`closeNamed` take the value to insert. A prop, where the component has one, still wins.

```ts
// src/routes/+layout.ts (or main.ts), with Paraglide
import { setLabels } from '@dorsk/tsumikit';
import { m } from '$lib/paraglide/messages';

setLabels({
  closeDialog: () => m.close_dialog(),
  nextPage: () => m.next_page(),
  previousPage: () => m.previous_page(),
  page: (n) => m.page_n({ n }),
});
```

The labels are module state shared by every render, on the server too: pass functions that
resolve the locale per call (Paraglide's do), never strings resolved for one request.

## Built on the platform

Interactive components lean on modern web features rather than reimplementing
them in JS — less code, better a11y, fewer edge cases:

- **`<dialog>`** for Modal — top-layer rendering, real focus trap, inert
  background, focus restore and `::backdrop`, all from the browser.
- **Popover API** (`popover` / `popovertarget`) for Popover & Menu — top layer
  (no z-index races), light-dismiss and Escape handled natively; we add only
  smart placement (anchors to the trigger, flips into the viewport, and caps a
  panel taller than the room on either side so it scrolls inside with focus
  kept in it).
- **Native form controls** under Checkbox / RadioGroup / Select / Switch — real
  keyboard, form participation and a11y; only the visuals are tokenised.
- **`color-scheme`** per theme so native widgets/scrollbars match; **`@media
  (forced-colors)`** (Windows High Contrast) and **`prefers-contrast`** support;
  **`prefers-reduced-motion`** disables animation globally.
- **Intrinsic responsive layout**: `<AutoGrid>` (auto-fit + `minmax`) and `.cq`
  (container queries) adapt to available space, not just viewport breakpoints.
