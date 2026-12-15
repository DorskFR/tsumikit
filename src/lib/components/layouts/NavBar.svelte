<script lang="ts">
	// Horizontal navigation: a `<nav>` landmark of items, one marked current.
	// An item with `href` is an `<a aria-current="page">`; one without is a
	// `<button>` that sets the bindable `value`. When every item is a button the
	// row is a `tablist` (roving tabindex, ←/→/Home/End, `aria-selected`).
	// `placement="bar"` pins it to the bottom edge over `--z-nav` with safe-area
	// padding; `variant="floating"` makes it an inset rounded card. `center`
	// reserves a notch in the middle of the row, items split around it.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import type { IconName } from '#lib/components/atoms/Icon.svelte';

	export interface NavBarItem {
		/** Renders an `<a>`; without it the item is a `<button>`. */
		href?: string;
		/** Selects the item through the bar's `value`. */
		value?: string;
		label: string;
		icon?: IconName;
		/** Rendered instead of `icon` when set. */
		emoji?: string;
		/** Count or short text pinned to the glyph. 0 / '' render nothing. */
		badge?: number | string;
		/** Overrides the `value` match. */
		current?: boolean;
		/** `preventDefault()` skips the `value` change. */
		onclick?: (e: MouseEvent) => void;
		/** Id of the panel a tab shows (`aria-controls`). */
		controls?: string;
	}

	let {
		items,
		label,
		value = $bindable(),
		onchange,
		center,
		placement = 'inline',
		orientation = 'stacked',
		variant = 'flush',
		labels = 'fit',
		maxWidth,
		centerWidth = '4.5rem',
		centerRaise,
		class: klass = '',
		style: styleProp = '',
		...rest
	}: {
		items: NavBarItem[];
		/** Accessible name of the `<nav>` landmark. */
		label: string;
		/** `value` of the current item, for in-page views without routes. */
		value?: string;
		onchange?: (value: string) => void;
		/** Fills a notch in the middle of the row (`centerWidth`), may rise above it (`centerRaise`). */
		center?: Snippet;
		/** 'bar' = fixed to the bottom edge with safe-area padding. */
		placement?: 'bar' | 'inline';
		/** Icon over label vs icon beside label. */
		orientation?: 'stacked' | 'inline';
		/** 'floating' = rounded elevated card inset from the edges. */
		variant?: 'flush' | 'floating';
		/**
		 * Stacked labels that run out of room. 'fit' drops the font one type-scale
		 * step, to 10px, when the longest word does not fit, then wraps to two
		 * lines, then ellipsis. 'truncate' = one line with ellipsis at full size.
		 * 'full' never clips: labels spill past their item.
		 */
		labels?: 'fit' | 'truncate' | 'full';
		/** Caps and centres the row of items. */
		maxWidth?: string;
		/** Width of the `center` notch (any CSS length). */
		centerWidth?: string;
		/** How far `center` rises above the row (any CSS length). */
		centerRaise?: string;
		class?: string;
		style?: string;
		[key: string]: unknown;
	} = $props();

	// Widest word across the labels in em, rounded up from typical UI sans metrics.
	const charEm = (c: string) =>
		/[ijlI.,:;!|']/.test(c) ? 0.28
		: /[frtJ]/.test(c) ? 0.4
		: /[mwMW]/.test(c) ? 0.94
		: /[A-Z]/.test(c) ? 0.72
		: /[0-9]/.test(c) ? 0.58
		: /[a-z]/.test(c) ? 0.6
		: c >= '\u2e80' ? 1
		: 0.62;
	const labelEm = $derived(
		Math.max(
			1,
			...items.flatMap((item) => item.label.split(/\s+/).map((w) => [...w].reduce((sum, c) => sum + charEm(c), 0)))
		).toFixed(2)
	);
	const fitFontSize = $derived(
		orientation === 'stacked' && labels === 'fit'
			? `calc(var(--fs-micro) + round(down, clamp(0px, 100cqi / ${labelEm} - var(--fs-micro), var(--fs-xs) - var(--fs-micro)), var(--fs-xs) - var(--fs-micro)))`
			: undefined
	);

	const hasBadge = (badge: NavBarItem['badge']) =>
		badge !== undefined && badge !== null && badge !== '' && badge !== 0;

	const tabs = $derived(items.length > 0 && items.every((item) => !item.href));
	const isCurrent = (item: NavBarItem) =>
		item.current ?? (item.value !== undefined && item.value === value);
	const focusIndex = $derived(Math.max(0, items.findIndex(isCurrent)));
	const split = $derived(Math.ceil(items.length / 2));

	function select(item: NavBarItem, e: MouseEvent) {
		item.onclick?.(e);
		if (e.defaultPrevented || item.value === undefined || item.value === value) return;
		value = item.value;
		onchange?.(item.value);
	}

	function onkeydown(e: KeyboardEvent) {
		const list = e.currentTarget as HTMLElement;
		const all = [...list.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
		const i = all.indexOf(e.target as HTMLButtonElement);
		if (i < 0) return;
		let next: number;
		if (e.key === 'ArrowRight') next = (i + 1) % all.length;
		else if (e.key === 'ArrowLeft') next = (i - 1 + all.length) % all.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = all.length - 1;
		else return;
		e.preventDefault();
		all[next].focus();
		all[next].click();
	}
</script>

{#snippet glyph(item: NavBarItem)}
	<span class="navbar-glyph">
		{#if item.emoji}
			<span class="navbar-emoji" aria-hidden="true">{item.emoji}</span>
		{:else if item.icon}
			<Icon name={item.icon} size={20} />
		{/if}
		{#if hasBadge(item.badge)}
			<span class="navbar-badge">{item.badge}</span>
		{/if}
	</span>
	<span class="navbar-label" style:font-size={fitFontSize}>{item.label}</span>
{/snippet}

{#snippet entry(item: NavBarItem, i: number)}
	{#if item.href}
		<a
			href={item.href}
			class="navbar-link"
			class:current={isCurrent(item)}
			aria-current={isCurrent(item) ? 'page' : undefined}
			onclick={(e) => select(item, e)}
		>
			{@render glyph(item)}
		</a>
	{:else if tabs}
		<!-- tsumikit-lint-ignore no-raw-control -- tab of the bar's own tablist: stacked glyph and label styled by the bar -->
		<button
			type="button"
			role="tab"
			class="navbar-link"
			class:current={isCurrent(item)}
			aria-selected={isCurrent(item)}
			aria-controls={item.controls}
			tabindex={i === focusIndex ? 0 : -1}
			onclick={(e) => select(item, e)}
		>
			{@render glyph(item)}
		</button>
	{:else}
		<!-- tsumikit-lint-ignore no-raw-control -- in-page item of the bar: same chrome as its links -->
		<button
			type="button"
			class="navbar-link"
			class:current={isCurrent(item)}
			aria-current={isCurrent(item) ? 'page' : undefined}
			onclick={(e) => select(item, e)}
		>
			{@render glyph(item)}
		</button>
	{/if}
{/snippet}

<nav
	data-tsu="NavBar"
	aria-label={label}
	class="navbar labels-{labels} {klass}"
	class:bar={placement === 'bar'}
	class:floating={variant === 'floating'}
	class:stacked={orientation === 'stacked'}
	style={styleProp || undefined}
	{...rest}
>
	<div class="navbar-row" style:max-width={maxWidth}>
		<div
			class="navbar-inner"
			class:split={!!center}
			style:grid-template-columns={center ? `minmax(0, 1fr) ${centerWidth} minmax(0, 1fr)` : undefined}
			role={tabs ? 'tablist' : undefined}
			aria-label={tabs ? label : undefined}
			onkeydown={tabs ? onkeydown : undefined}
		>
			{#if center}
				<div class="navbar-side" role="none">
					{#each items.slice(0, split) as item, i (`${i}:${item.href ?? item.value ?? item.label}`)}
						{@render entry(item, i)}
					{/each}
				</div>
				<span class="navbar-notch" aria-hidden="true"></span>
				<div class="navbar-side" role="none">
					{#each items.slice(split) as item, j (`${split + j}:${item.href ?? item.value ?? item.label}`)}
						{@render entry(item, split + j)}
					{/each}
				</div>
			{:else}
				{#each items as item, i (`${i}:${item.href ?? item.value ?? item.label}`)}
					{@render entry(item, i)}
				{/each}
			{/if}
		</div>
		{#if center}
			<div
				class="navbar-center"
				style:width={centerWidth}
				style:top={centerRaise ? `calc(-1 * ${centerRaise})` : undefined}
				style:bottom={centerRaise}
			>
				{@render center()}
			</div>
		{/if}
	</div>
</nav>

<style>
	.navbar {
		min-width: 0;
	}
	.navbar-row {
		position: relative;
		min-width: 0;
		margin-inline: auto;
	}
	.navbar-inner {
		display: flex;
		align-items: stretch;
		justify-content: space-around;
		gap: var(--sp-1);
		min-width: 0;
		min-height: var(--nav-h);
	}
	.navbar-inner.split {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 4.5rem minmax(0, 1fr);
	}
	.navbar-side {
		display: flex;
		align-items: stretch;
		gap: var(--sp-1);
		min-width: 0;
	}
	.navbar-center {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 4.5rem;
		transform: translateX(-50%);
	}
	.bar {
		position: fixed;
		inset-inline: 0;
		bottom: 0;
		z-index: var(--z-nav);
		padding-bottom: var(--safe-bottom);
		padding-inline: max(var(--safe-left), var(--sp-1)) max(var(--safe-right), var(--sp-1));
		background: color-mix(in srgb, var(--bg-elevated) 88%, transparent);
		backdrop-filter: blur(12px);
		border-top: var(--edge-width) solid var(--surface-edge);
	}
	.floating {
		padding: var(--sp-1);
		border: var(--edge-width) solid var(--raised-edge);
		border-radius: var(--r-md);
		background: var(--raised-fill);
		box-shadow: var(--raised-shadow);
	}
	.bar.floating {
		left: calc(var(--sp-2) + var(--safe-left));
		right: calc(var(--sp-2) + var(--safe-right));
		bottom: calc(var(--sp-2) + var(--safe-bottom));
		backdrop-filter: none;
	}
	.navbar-link {
		position: relative;
		display: flex;
		flex: 1 1 0;
		min-width: 0;
		min-height: var(--touch-target);
		flex-direction: row;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		padding: var(--sp-2);
		border: none;
		border-radius: var(--r-md);
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: var(--fw-semibold);
		text-decoration: none;
		cursor: pointer;
		transition:
			background var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}
	/* Inline items share one width, so they all switch to icon-over-label at once. */
	.navbar:not(.stacked) .navbar-link {
		container-type: inline-size;
		flex-wrap: wrap;
		row-gap: var(--sp-0-5);
		padding-inline: var(--sp-1);
	}
	.stacked .navbar-link {
		flex-direction: column;
		gap: var(--sp-0-5);
		font-size: var(--fs-xs);
	}
	@media (hover: hover) and (pointer: fine) {
		.navbar-link:hover {
			background: var(--bg-elevated-2);
			color: var(--text);
			text-decoration: none;
			transition-duration: var(--dur-instant);
		}
	}
	.navbar-link.current {
		color: var(--accent-text);
		background: var(--accent-tint);
	}
	.navbar-glyph {
		position: relative;
		display: inline-flex;
		flex: none;
		align-items: center;
	}
	.navbar-emoji {
		font-size: var(--fs-lg);
		line-height: var(--lh-none);
	}
	.navbar-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.stacked .navbar-label {
		max-width: 100%;
	}
	.navbar:not(.stacked) .navbar-label {
		flex: 1 1 0;
		max-width: max-content;
	}
	@container (max-width: 7rem) {
		.navbar:not(.stacked) .navbar-label {
			flex-basis: 100%;
			max-width: 100%;
			text-align: center;
		}
	}
	.stacked.labels-fit :is(.navbar-inner, .navbar-side) {
		gap: 0;
	}
	.stacked.labels-fit .navbar-link {
		justify-content: flex-start;
		container-type: inline-size;
		contain-intrinsic-inline-size: 4rem;
		padding-inline: 0;
	}
	.stacked.labels-fit .navbar-label {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		line-height: var(--lh-tight);
		text-align: center;
		white-space: normal;
	}
	.labels-full .navbar-label {
		max-width: none;
		overflow: visible;
	}
	.navbar-badge {
		position: absolute;
		top: calc(-1 * var(--sp-1));
		left: calc(100% - var(--sp-1));
		padding-inline: var(--sp-1);
		min-width: 1rem;
		border-radius: var(--r-pill);
		background: var(--accent);
		color: var(--text-on-accent);
		font-size: var(--fs-xs);
		line-height: 1rem;
		text-align: center;
	}
</style>
