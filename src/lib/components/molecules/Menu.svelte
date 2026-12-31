<script lang="ts" module>
	export interface MenuItem {
		label: string;
		/** Stable row identity; labels may repeat. */
		id?: string;
		/** Required for button rows; a `control` row's hosted control acts on its own. */
		onselect?: () => void;
		icon?: import('#lib/components/atoms/Icon.svelte').IconName;
		danger?: boolean;
		disabled?: boolean;
		/** Free-form trailing pill ("admin", "pro", "beta"…), rendered as a Badge after the label. */
		tag?: string;
		tagTone?: import('svelte').ComponentProps<typeof import('#lib/components/atoms/Badge.svelte').default>['tone'];
		/**
		 * Two-state item: rendered as `menuitemcheckbox` with `aria-checked`. The check
		 * glyph stands at the trailing edge. Icons lead: in a menu where any row has one, a row
		 * without an icon keeps the empty column.
		 */
		pressed?: boolean;
		/** Selecting this item leaves the menu open (overrides the menu's `closeOnSelect`). */
		keepOpen?: boolean;
		/** Custom row content (a rename Input, a slider…) replacing icon/label/tag. */
		content?: import('svelte').Snippet<[MenuItem]>;
		/**
		 * A row that is itself a control (a native `<select>`, a nested Popover trigger):
		 * rendered as a non-button row with the menu's icon column and row height, its
		 * first focusable element joining ↑/↓ navigation. Replaces label/tag; `onselect`,
		 * `pressed` and `keepOpen` do not apply.
		 */
		control?: import('svelte').Snippet<[MenuItem, { close: () => void }]>;
		/**
		 * Extra attributes for the rendered row — `data-*`, `title`, `aria-describedby`…
		 * The row's own semantics (`role`, `aria-checked`, `disabled`, `class`, `onclick`)
		 * are applied after and win.
		 */
		attrs?: import('svelte/elements').HTMLButtonAttributes;
	}
</script>

<script lang="ts">
	// Dropdown menu: a Popover whose panel carries the WAI-ARIA `menu` role. Items are
	// `menuitem`s navigable with ↑/↓/Home/End, activated with Enter/Space (and
	// click). Selecting an item runs its action and closes the menu unless the menu
	// sets `closeOnSelect={false}` or the item sets `keepOpen`. Focus moves
	// to the first item when the menu opens. Escape / click-outside close it
	// (inherited from the native popover). An item's `tag` renders as a soft
	// Badge pill after the label; the `tag` snippet replaces that pill.
	import type { ComponentProps, Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Popover from '#lib/components/molecules/Popover.svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import Badge from '#lib/components/atoms/Badge.svelte';
	import { menuHasIcons, menuItemCloses, menuItemGlyphs } from '#lib/components/molecules/menu-item.js';
	import { cutTitle } from '#lib/components/molecules/cut-title.js';
	import { playSound } from '#lib/sound.js';

	type PopoverProps = ComponentProps<typeof Popover>;
	type TriggerChrome = Pick<
		PopoverProps,
		| 'variant'
		| 'tone'
		| 'size'
		| 'box'
		| 'pill'
		| 'control'
		| 'block'
		| 'triggerClass'
		| 'title'
		| 'bare'
		| 'hitArea'
		| 'disabled'
		| 'gap'
		| 'count'
		| 'countMax'
		| 'pressed'
		| 'onopen'
		| 'onclose'
	>;

	let {
		label,
		items,
		trigger,
		tag,
		placement = 'bottom-start',
		variant,
		tone,
		size,
		box,
		pill,
		control,
		block,
		triggerClass,
		title,
		bare,
		hitArea,
		disabled,
		gap,
		count,
		countMax,
		pressed,
		onopen,
		onclose,
		open = $bindable(false),
		closeOnSelect = true,
		class: klass = '',
		style: styleProp = '',
		panelClass = '',
		panelStyle = '',
		sound = true,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, keyof Own> & Own = $props();

	type Own = {
		label: string;
		items: MenuItem[];
		trigger: Snippet;
		/** Custom trailing content for items that carry a `tag`. */
		tag?: Snippet<[MenuItem]>;
		placement?: 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';
		/** Bindable open state; set it to open/close programmatically. */
		open?: boolean;
		/** Close the menu after an item is selected; a per-item `keepOpen` wins over it. */
		closeOnSelect?: boolean;
		class?: string;
		style?: string;
		/** Class / inline style on the floating panel; `panelStyle` is how you
		 *  size or cap it (`min-width`, `max-height`, `padding`). */
		panelClass?: string;
		panelStyle?: string;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
	} & TriggerChrome;

	const iconColumn = $derived(menuHasIcons(items));
	let listEl = $state<HTMLDivElement | null>(null);
	// The activated row keeps its accent flash while the menu runs its exit.
	let flashed = $state<string | null>(null);

	const ROW_TARGET = ':is(select, input, textarea, button):not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

	function targets(): HTMLElement[] {
		if (!listEl) return [];
		const rows = listEl.querySelectorAll<HTMLElement>(
			':scope > [role="menuitem"]:not(:disabled), :scope > [role="menuitemcheckbox"]:not(:disabled), :scope > .menu-row:not([inert])'
		);
		return Array.from(rows).flatMap((row) => {
			if (!row.classList.contains('menu-row')) return [row];
			const control = row.querySelector<HTMLElement>(ROW_TARGET);
			return control ? [control] : [];
		});
	}
	function focusAt(i: number) {
		const b = targets();
		if (b.length) b[(i + b.length) % b.length].focus();
	}
	function onkeydown(e: KeyboardEvent) {
		if ((e.target as Element).closest('[popover]') !== listEl?.closest('[popover]')) return;
		const b = targets();
		const i = b.indexOf(document.activeElement as HTMLElement);
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			focusAt(i + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			focusAt(i - 1);
		} else if (e.key === 'Home') {
			e.preventDefault();
			focusAt(0);
		} else if (e.key === 'End') {
			e.preventDefault();
			focusAt(b.length - 1);
		}
	}
	function select(item: MenuItem, key: string, close: () => void) {
		if (item.disabled) return;
		playSound('click', sound);
		if (menuItemCloses(item, closeOnSelect)) {
			flashed = key;
			close();
		}
		item.onselect?.();
	}
</script>

<Popover
	{...rest}
	{label}
	{placement}
	{trigger}
	{variant}
	{tone}
	{size}
	{box}
	{pill}
	{control}
	{block}
	{triggerClass}
	{title}
	class={klass}
	style={styleProp}
	{panelClass}
	{panelStyle}
	{bare}
	{hitArea}
	{disabled}
	{gap}
	{count}
	{countMax}
	{pressed}
	{sound}
	role="menu"
	haspopup="menu"
	bind:open
	{onclose}
	onopen={() => {
		flashed = null;
		queueMicrotask(() => focusAt(0));
		onopen?.();
	}}
>
	{#snippet children({ close }: { close: () => void })}
	<div bind:this={listEl} role="none" class="menu" data-tsu="Menu" tabindex="-1" {onkeydown}>
		{#each items as item, i (item.id ?? `${i}:${item.label}`)}
			{@const key = item.id ?? `${i}:${item.label}`}
			{#if item.control}
			<div {...item.attrs as HTMLAttributes<HTMLDivElement>} role="none" class="menu-item menu-row" class:danger={item.danger} inert={item.disabled}>
				{#if item.icon}<Icon name={item.icon} />{/if}
				{@render item.control(item, { close })}
			</div>
			{:else}
			<!-- tsumikit-lint-ignore no-raw-control -- a role=menuitem row -->
			<button
				type="button"
				{...item.attrs}
				role={item.pressed === undefined ? 'menuitem' : 'menuitemcheckbox'}
				aria-checked={item.pressed === undefined ? undefined : item.pressed}
				class="menu-item"
				class:danger={item.danger}
				class:on={item.pressed}
				data-flash={flashed === key || undefined}
				disabled={item.disabled}
				tabindex="-1"
				onclick={() => select(item, key, close)}
			>
				{#if item.content}
					{@render item.content(item)}
				{:else}
				{@const glyphs = menuItemGlyphs(item, iconColumn)}
				{#if glyphs.leading === 'icon' && item.icon}<Icon name={item.icon} />{:else if glyphs.leading === 'blank'}<span class="menu-blank" aria-hidden="true"></span>{/if}
				<span class="menu-label" {@attach cutTitle}>{item.label}</span>
				{#if item.tag !== undefined}
					{#if tag}
						{@render tag(item)}
					{:else}
						<span class="menu-tag">
							<Badge size="xs" tone={item.tagTone ?? 'neutral'} border={false}>{item.tag}</Badge>
						</span>
					{/if}
				{/if}
				{#if glyphs.trailingCheck}<span class="menu-check"><Icon name="check" /></span>{/if}
				{/if}
			</button>
			{/if}
		{/each}
	</div>
	{/snippet}
</Popover>

<style>
	.menu {
		display: flex;
		flex-direction: column;
		gap: var(--sp-px);
	}
	.menu-item {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		width: 100%;
		text-align: left;
		padding: var(--sp-2) var(--sp-3);
		border: none;
		background: none;
		color: var(--text);
		border-radius: var(--r-sm);
		font-size: var(--fs-sm);
		white-space: nowrap;
		transition: background-color var(--dur-fast) var(--ease);
	}
	@media (pointer: coarse) {
		.menu-item {
			min-height: var(--touch-target);
		}
	}
	.menu-row {
		position: relative;
	}
	.menu-label {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* Highlight lands instantly and fades out: rows change at pointer speed. */
	.menu-item:focus-visible,
	.menu-row:focus-within,
	.menu-item[data-flash] {
		background: var(--bg-elevated-2);
		outline: none;
		transition-duration: var(--dur-instant);
	}
	.menu-item[data-flash] {
		background: var(--accent-tint-strong);
	}
	@media (hover: hover) and (pointer: fine) {
		.menu-item:hover:not(:disabled) {
			background: var(--bg-elevated-2);
			transition-duration: var(--dur-instant);
		}
	}
	.menu-item.danger {
		color: var(--danger);
	}
	.menu-blank {
		flex: none;
		width: 1em;
	}
	.menu-check {
		display: inline-flex;
		box-sizing: content-box;
		flex: none;
		width: 1em;
		margin-inline-start: auto;
		padding-inline-start: var(--sp-3);
		visibility: hidden;
	}
	.menu-item.on .menu-check {
		visibility: visible;
		color: var(--accent);
	}
	.menu-tag {
		display: inline-flex;
		flex: none;
		margin-inline-start: auto;
		padding-inline-start: var(--sp-3);
	}
	.menu-tag + .menu-check {
		margin-inline-start: 0;
		padding-inline-start: 0;
	}
	.menu-item:disabled,
	.menu-row[inert] {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
</style>
