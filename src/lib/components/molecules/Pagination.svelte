<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import type { ControlSize } from '#lib/size.js';
	// Page navigation in two flavours: page mode (`page` + `pageCount`) or
	// offset mode (`offset` + `limit` + `total`, page/pageCount derived and
	// `offset` written back). Numbered buttons collapse to prev / "3 / 12" /
	// next when the container is narrower than 24rem.
	import Text from '#lib/components/atoms/Text.svelte';
	import { playSound } from '#lib/sound.js';
	import { isModifiedClick } from '#lib/url-state.svelte.js';
	import IconButton from './IconButton.svelte';

	let {
		page = $bindable(1),
		pageCount,
		offset = $bindable(),
		limit,
		total,
		onchange,
		href,
		siblings = 1,
		showEdges = true,
		showRange = false,
		size = 'md',
		grow = false,
		shrink = true,
		block = false,
		label = kitLabel('pagination'),
		sound = true,
		class: klass = ''
	}: {
		/** 1-based current page. */
		page?: number;
		pageCount?: number;
		/** Offset mode: 0-based index of the first item; needs `limit` + `total`. */
		offset?: number;
		limit?: number;
		total?: number;
		onchange?: (page: number) => void;
		/** Pages become real links (`<a aria-current="page">`): middle-click opens a page in a new tab. */
		href?: (page: number) => string;
		/** Numbered pages shown on each side of the current one. */
		siblings?: number;
		/** Always show the first and last page. */
		showEdges?: boolean;
		/** Show "1–20 / 412" (offset mode) or "3 / 12" next to the buttons. */
		showRange?: boolean;
		size?: ControlSize;
		/** Fill the free space of a flex row (`flex: 1 1 0`). */
		grow?: boolean;
		/** `false` pins the box (`flex: none`) so a flex row cannot squeeze it. */
		shrink?: boolean;
		/** Full-width block. */
		block?: boolean;
		label?: string;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		class?: string;
	} = $props();

	const offsetMode = $derived(offset !== undefined && limit !== undefined && total !== undefined);
	const count = $derived(
		Math.max(
			1,
			offsetMode ? Math.ceil((total as number) / Math.max(1, limit as number)) : (pageCount ?? 1)
		)
	);
	const current = $derived(
		Math.min(
			count,
			Math.max(
				1,
				offsetMode ? Math.floor((offset as number) / Math.max(1, limit as number)) + 1 : page
			)
		)
	);

	const ELLIPSIS = -1;
	const items = $derived.by((): number[] => {
		const out: number[] = [];
		const lo = Math.max(1, current - siblings);
		const hi = Math.min(count, current + siblings);
		if (showEdges && lo > 1) {
			out.push(1);
			if (lo > 2) out.push(ELLIPSIS);
		}
		for (let p = lo; p <= hi; p++) out.push(p);
		if (showEdges && hi < count) {
			if (hi < count - 1) out.push(ELLIPSIS);
			out.push(count);
		}
		return out;
	});

	const rangeText = $derived.by(() => {
		if (offsetMode) {
			const t = total as number;
			const from = t === 0 ? 0 : (current - 1) * (limit as number) + 1;
			const to = Math.min(t, current * (limit as number));
			return `${from}–${to} / ${t}`;
		}
		return `${current} / ${count}`;
	});

	// The query container has no width of its own; this is the width of its fullest page window, so a flex
	// row or a shrink-to-fit parent gives it room and it does not resize from page to page.
	const naturalWidth = $derived.by(() => {
		const tier = size === 'sm' ? 'sm' : 'md';
		const pages = Math.min(count, 2 * siblings + (showEdges ? 5 : 1));
		const cell = `max(var(--box-${tier}), 2 * (var(--control-px-${tier}) + var(--edge-width)) + ${String(count).length}ch)`;
		const range = showRange ? ` + var(--sp-1) + var(--sp-2) + ${rangeText.length}ch` : '';
		return `max(24.0625rem, 2 * var(--box-${tier}) + ${pages} * ${cell} + ${pages + 1} * var(--sp-1)${range})`;
	});

	function go(p: number) {
		const next = Math.min(count, Math.max(1, p));
		if (next === current) return;
		playSound('click', sound);
		page = next;
		if (offsetMode) offset = (next - 1) * (limit as number);
		onchange?.(next);
	}
	function onlinkclick(e: MouseEvent, p: number) {
		if (!isModifiedClick(e)) go(p);
	}
</script>

<nav
	data-tsu="Pagination"
	class="pagination {klass}"
	class:grow={grow}
	class:no-shrink={!shrink}
	class:block={block}
	class:pagination-sm={size === 'sm'}
	aria-label={label}
	style:contain-intrinsic-inline-size={naturalWidth}
>
	<IconButton
		icon="chevron-left"
		label={kitLabel('previousPage')}
		box={size === 'sm' ? 'sm' : 'md'}
		disabled={current <= 1}
		href={href?.(current - 1)}
		sound={false}
		onclick={(e) => onlinkclick(e, current - 1)}
	/>
	<ol class="pages">
		{#each items as item, i (item === ELLIPSIS ? `e${i}` : item)}
			<li>
				{#if item === ELLIPSIS}
					<span class="ellipsis" aria-hidden="true">…</span>
				{:else if href}
					<a
						href={href(item)}
						class="page"
						class:on={item === current}
						aria-current={item === current ? 'page' : undefined}
						aria-label={kitLabel('page', item)}
						onclick={(e) => onlinkclick(e, item)}
					>
						<span class="page-num">{item}</span>
					</a>
				{:else}
					<!-- tsumikit-lint-ignore no-raw-control -- a page number cell of the pager -->
					<button
						type="button"
						class="page"
						class:on={item === current}
						aria-current={item === current ? 'page' : undefined}
						aria-label={kitLabel('page', item)}
						onclick={() => go(item)}
					>
						<span class="page-num">{item}</span>
					</button>
				{/if}
			</li>
		{/each}
	</ol>
	<Text class="compact" size="sm" numeric tone="muted" aria-live="polite">{current} / {count}</Text>
	<IconButton
		icon="chevron-right"
		label={kitLabel('nextPage')}
		box={size === 'sm' ? 'sm' : 'md'}
		disabled={current >= count}
		href={href?.(current + 1)}
		sound={false}
		onclick={(e) => onlinkclick(e, current + 1)}
	/>
	{#if showRange}
		<Text class="range" size="sm" numeric tone="muted">{rangeText}</Text>
	{/if}
</nav>

<style>
	.grow {
		flex: 1 1 0;
		min-width: 0;
	}
	.no-shrink {
		flex: none;
	}
	.block {
		display: flex;
		width: 100%;
	}
	.pagination {
		container-type: inline-size;
		max-width: 100%;
		display: flex;
		align-items: center;
		gap: var(--sp-1);
		flex-wrap: wrap;
	}
	/* Room for the compact prev / "3 / 12" / next form. */
	.pagination:not(.grow) {
		min-width: min(100%, 11rem);
	}
	.pages {
		display: flex;
		align-items: center;
		gap: var(--sp-1);
		min-width: 0;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.pages li {
		display: flex;
		min-width: 0;
	}
	/* A page label wider than its cell ends in an ellipsis; the cell's
	   aria-label keeps the full number. */
	.page-num {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		line-height: var(--lh-normal);
	}
	.page {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--box-md);
		max-width: 100%;
		height: var(--box-md);
		padding: 0 var(--control-px-md);
		border: var(--edge-width) solid transparent;
		border-radius: var(--r-md);
		background: transparent;
		color: var(--text-muted);
		font-size: var(--control-fs-md);
		font-variant-numeric: tabular-nums;
		text-decoration: none;
		cursor: pointer;
		transition:
			background var(--dur-fast) ease,
			border-color var(--dur-fast) ease,
			color var(--dur-fast) ease,
			translate var(--dur-fast) ease,
			scale var(--dur-fast) var(--ease-out);
	}
	.page:active {
		scale: var(--press-scale);
		transition:
			background var(--dur-fast) ease,
			border-color var(--dur-fast) ease,
			color var(--dur-fast) ease,
			translate var(--dur-fast) ease,
			scale var(--dur-press) var(--ease-out);
	}
	@media (hover: hover) and (pointer: fine) {
		.page:hover {
			background: var(--bg-elevated-2);
			color: var(--text);
			translate: 0 calc(-1 * var(--hover-lift));
		}
	}
	.page.on {
		background: var(--accent-tint);
		border-color: var(--accent-edge);
		color: var(--accent-text);
		font-weight: var(--fw-semibold);
	}
	.pagination-sm .page {
		min-width: var(--box-sm);
		height: var(--box-sm);
		padding: 0 var(--control-px-sm);
		font-size: var(--control-fs-sm);
	}
	.ellipsis {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--box-md);
		color: var(--text-faint);
	}
	.pagination :global(.compact) {
		display: none;
		padding: 0 var(--sp-2);
	}
	.pagination :global(.range) {
		margin-left: var(--sp-2);
	}
	@container (max-width: 24rem) {
		.pages {
			display: none;
		}
		.pagination :global(.compact) {
			display: inline;
		}
	}
</style>
