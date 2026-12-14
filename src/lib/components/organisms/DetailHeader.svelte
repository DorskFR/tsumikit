<script lang="ts">
	// Detail page header: artwork, the page title as its only h1, subtitle, meta
	// and one ActionBar. Below 36rem of its own width it stacks; above, the
	// artwork sits beside the text.
	import type { Snippet } from 'svelte';
	import Artwork from '../atoms/Artwork.svelte';
	import type { IconName } from '../atoms/Icon.svelte';
	import ActionBar from './ActionBar.svelte';
	import type { PageAction } from './action-plan.js';

	let {
		title,
		eyebrow,
		subtitle,
		meta = [],
		artwork,
		primary,
		secondary = [],
		actionsLabel,
		moreLabel,
		maxInline,
		assumeWidth,
		titleVisible = $bindable(true),
		class: klass = '',
		children,
		...rest
	}: {
		title: string;
		/** Kind of page above the title ("Album", "Series"). */
		eyebrow?: string;
		subtitle?: string | Snippet;
		/** Short facts joined with a middle dot ("2020", "11 songs"). */
		meta?: string[];
		/** `src: null` keeps the seeded placeholder; omit `artwork` for a text-only header. */
		artwork?: {
			src?: string | null;
			alt?: string;
			seed?: string;
			aspect?: string;
			fallback?: 'initials' | 'icon' | 'none';
			icon?: IconName;
		};
		primary?: PageAction;
		secondary?: PageAction[];
		/** Accessible name of the action toolbar. Defaults to "{title} actions". */
		actionsLabel?: string;
		moreLabel?: string;
		maxInline?: number;
		/** Lay out for this header width (rem) instead of container queries: for static renderers without them. */
		assumeWidth?: number;
		/** False once the h1 has scrolled out of view: an app bar shows the title only then. */
		titleVisible?: boolean;
		class?: string;
		/** Description or extra content under the actions. */
		children?: Snippet;
		[key: string]: unknown;
	} = $props();

	let heading = $state<HTMLElement | null>(null);

	$effect(() => {
		const node = heading;
		if (!node || typeof IntersectionObserver === 'undefined') return;
		const io = new IntersectionObserver(([entry]) => {
			titleVisible = entry.isIntersecting;
		});
		io.observe(node);
		return () => io.disconnect();
	});

	const hasActions = $derived(!!primary || secondary.length > 0);
	const WIDE = 36;
	const mode = $derived(assumeWidth === undefined ? 'auto' : assumeWidth >= WIDE ? 'wide' : 'compact');
	const barWidth = $derived.by(() => {
		if (assumeWidth === undefined || mode !== 'wide' || !artwork) return assumeWidth;
		return assumeWidth - Math.min(14, Math.max(9, 0.3 * assumeWidth)) - 1.5;
	});
</script>

<header
	data-tsu="DetailHeader"
	class="detail-header {mode} {klass}"
	class:has-art={!!artwork}
	{...rest}
>
	<div class="dh-body">
		{#if artwork}
			<div class="dh-art">
				<Artwork
					src={artwork.src}
					alt={artwork.alt ?? ''}
					seed={artwork.seed ?? title}
					aspect={artwork.aspect ?? '1/1'}
					fallback={artwork.fallback}
					icon={artwork.icon}
				/>
			</div>
		{/if}
		<div class="dh-text">
			{#if eyebrow}<p class="dh-eyebrow">{eyebrow}</p>{/if}
			<h1 bind:this={heading} class="dh-title">{title}</h1>
			{#if subtitle}
				<div class="dh-subtitle">
					{#if typeof subtitle === 'string'}{subtitle}{:else}{@render subtitle()}{/if}
				</div>
			{/if}
			{#if meta.length}
				<p class="dh-meta">
					{#each meta as fact, i (i)}{#if i}<span aria-hidden="true">{" · "}</span>{/if}<span>{fact}</span>{/each}
				</p>
			{/if}
			{#if hasActions}
				<ActionBar
					class="dh-actions"
					{primary}
					{secondary}
					label={actionsLabel ?? `${title} actions`}
					{moreLabel}
					{maxInline}
					assumeWidth={barWidth}
				/>
			{/if}
		</div>
	</div>
	{#if children}<div class="dh-extra">{@render children()}</div>{/if}
</header>

<style>
	.detail-header {
		container: detail-header / inline-size;
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
		min-width: 0;
	}
	.dh-body {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
	}
	.dh-art {
		width: min(13rem, 66%);
	}
	.dh-text {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		min-width: 0;
	}
	.dh-eyebrow {
		margin: 0;
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		color: var(--text-muted);
	}
	.dh-title {
		margin: 0;
		font-size: var(--fs-xl);
		font-weight: var(--fw-bold);
		line-height: var(--lh-tight);
		overflow-wrap: break-word;
		text-wrap: balance;
	}
	.dh-subtitle {
		font-size: var(--fs-base);
		color: var(--text);
	}
	.dh-meta {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.dh-text :global(.dh-actions) {
		margin-top: var(--sp-3);
	}
	@container detail-header (min-width: 36rem) {
		.auto.has-art .dh-body {
			display: grid;
			grid-template-columns: clamp(9rem, 30%, 14rem) minmax(0, 1fr);
			align-items: end;
			gap: var(--sp-6);
		}
		.auto .dh-art {
			width: auto;
		}
		.auto .dh-title {
			font-size: var(--fs-2xl);
		}
	}
	.wide.has-art .dh-body {
		display: grid;
		grid-template-columns: clamp(9rem, 30%, 14rem) minmax(0, 1fr);
		align-items: end;
		gap: var(--sp-6);
	}
	.wide .dh-art {
		width: auto;
	}
	.wide .dh-title {
		font-size: var(--fs-2xl);
	}
</style>
