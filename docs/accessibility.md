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
- Scroll areas (CodeBlock, DataTable, ConversationFeed, PullToRefresh, code and tables in
  Prose) are labelled tab stops while their content overflows, so the arrow keys scroll them
  in every browser.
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

Relative times ("3m ago") and NotificationCenter's day headings use labels too. `timeSeconds` to
`timeYears` write one amount, `timeAgo` / `timeIn` wrap it. `today` and `yesterday` name the two last
days; older days are written out in the language of `dateLocale`, else of `<html lang>`, else English:

```ts
setLabels({
  today: 'Aujourd’hui',
  yesterday: 'Hier',
  dateLocale: 'fr',
  timeAgo: (duration) => `il y a ${duration}`,
  timeIn: (duration) => `dans ${duration}`,
  timeSeconds: (n) => `${n} s`,
  timeMinutes: (n) => `${n} min`,
  timeHours: (n) => `${n} h`,
  timeDays: (n) => `${n} j`,
  timeMonths: (n) => `${n} mois`,
  timeYears: (n) => `${n} ${n > 1 ? 'ans' : 'an'}`,
});
```

Props whose default is English (`CopyButton label`, `LoadMore loadingLabel`, `DataTable
selectAllLabel`, Scrim's "Close"…) default to their key, so `setLabels` covers them too.
Spinner announces `loading`; pass `decorative` (or `label=""`) when the surrounding text
already says what is loading. `label={undefined}` still announces the default.

<details>
<summary>All 140 keys and their English defaults</summary>

| Key | Default |
| --- | --- |
| `actions` | Actions |
| `all` | All |
| `allCaughtUp` | You are all caught up. |
| `attach` | Attach |
| `auto` | Auto |
| `back` | Back |
| `branch` | Branch |
| `cancel` | Cancel |
| `carousel` | Carousel |
| `chooseEmoji` | Choose an emoji |
| `chooseFile` | Choose file |
| `chooseSlide` | Choose slide |
| `clear` | Clear |
| `close` | Close |
| `closeDialog` | Close dialog |
| `closeNamed` | Close {name} |
| `closeNotifications` | Close notifications |
| `closePanel` | Close panel |
| `closeTab` | Close tab |
| `code` | Code |
| `confirm` | Confirm |
| `copied` | Copied |
| `copy` | Copy |
| `copyFailed` | Copy failed |
| `dark` | Dark |
| `date` | Date |
| `dateLocale` | (empty: the page's `<html lang>`, then English) |
| `dateTime` | Date+time |
| `details` | Details |
| `dismiss` | Dismiss |
| `dismissNamed` | Dismiss: {name} |
| `displayMode` | Display mode |
| `done` | Done |
| `dropFiles` | Drop files here |
| `error` | Error |
| `experimental` | beta |
| `failedToLoad` | Failed to load |
| `fields` | Fields |
| `filterNotifications` | Filter notifications |
| `followSystem` | Follow the system light/dark setting |
| `invalidValue` | Invalid value |
| `jumpToLatest` | Jump to latest |
| `largerText` | Larger text |
| `light` | Light |
| `list` | List |
| `loading` | Loading |
| `loadingNotifications` | Loading notifications |
| `loadingStatus` | Loading… |
| `loadMore` | Load more |
| `loadOlder` | Load older |
| `localTime` | Local |
| `look` | Look |
| `mainNavigation` | Main navigation |
| `markAllRead` | Mark all read |
| `messagePlaceholder` | Message… |
| `messages` | Messages |
| `more` | More |
| `moreActions` | More actions |
| `motion` | Motion |
| `motionReducedMotionHint` | Your system asks for reduced motion: effects show their static fallback. |
| `mute` | Mute |
| `muted` | Muted |
| `needsAction` | Needs action |
| `nextPage` | Next page |
| `nextSlide` | Next slide |
| `noCap` | no cap |
| `noData` | No data. |
| `noEmojiMatches` | No emoji matches. |
| `noMoreItems` | No more items |
| `noNotifications` | No notifications |
| `notifications` | Notifications |
| `open` | Open |
| `operators` | Operators |
| `options` | Options |
| `page` | Page {n} |
| `pagination` | Pagination |
| `preview` | Preview |
| `previousPage` | Previous page |
| `previousSlide` | Previous slide |
| `primary` | Primary |
| `pullRequest` | Pull request |
| `pullToRefresh` | Pull to refresh |
| `refreshing` | Refreshing… |
| `relative` | Relative |
| `releaseToRefresh` | Release to refresh |
| `remove` | Remove |
| `reset` | Reset |
| `resize` | Resize |
| `resizeDialog` | Resize dialog width |
| `resizeNamed` | Resize {name} |
| `resizeSidebar` | Resize sidebar |
| `retry` | Retry |
| `search` | Search |
| `searchEmoji` | Search an emoji… |
| `seek` | Seek |
| `select` | Select |
| `selectAll` | Select all |
| `scrollArea` | Scrollable content |
| `selected` | {n} selected |
| `selection` | Selection |
| `selectPlaceholder` | Select… |
| `send` | Send |
| `showLess` | Show less |
| `showMore` | Show more |
| `sidePanel` | Side panel |
| `slide` | Slide {n} |
| `smallerText` | Smaller text |
| `sound` | Sound |
| `soundEffects` | Sound effects |
| `soundOffHint` | Off. Nothing is loaded until you turn it on. |
| `soundReducedMotionHint` | Decorative sounds are muted because your system asks for reduced motion. |
| `startRotation` | Start automatic rotation |
| `stopRotation` | Stop automatic rotation |
| `table` | Table |
| `tabs` | Tabs |
| `textSize` | Text size |
| `textSizeValue` | Text size: {level} |
| `theme` | Theme |
| `themeNamed` | Theme: {name} |
| `thinking` | Thinking |
| `time` | Time |
| `timeAgo` | `(duration) => …`: 3m ago |
| `timeDays` | `(n) => …`: 3d |
| `timeHours` | `(n) => …`: 3h |
| `timeIn` | `(duration) => …`: in 3m |
| `timeMinutes` | `(n) => …`: 3m |
| `timeMonths` | `(n) => …`: 3mo |
| `timeSeconds` | `(n) => …`: 3s |
| `timeYears` | `(n) => …`: 3y |
| `timeZone` | Time zone |
| `today` | Today |
| `toggleNavigation` | Toggle navigation |
| `toggleRemainingTime` | Toggle remaining time |
| `unixTime` | Unix |
| `unmute` | Unmute |
| `unread` | Unread |
| `values` | Values |
| `volume` | Volume |
| `working` | Working |
| `yesterday` | Yesterday |

</details>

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
