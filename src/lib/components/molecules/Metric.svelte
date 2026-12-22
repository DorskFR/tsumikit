<script lang="ts" module>
	import type { IconName } from '../atoms/Icon.svelte';
	import type { Tone } from '#lib/tone.js';

	export type MetricSegment = {
		glyph?: string;
		icon?: IconName;
		value: string | number;
		tone?: Tone;
		hint?: string;
	};
</script>

<script lang="ts">
	import { canonicalTone } from '#lib/tone.js';
	// KPI / stat tile — the dashboard's repeating "one number" card. Composes on
	// top of `Card` and lays out four parts:
	//   • an uppercase, letter-spaced micro-label (top-left)
	//   • a tinted icon chip (top-right) when `icon` is set
	//   • a large MONO value with an optional small unit baseline-aligned after it
	//   • a faint sub-line under the value (delta / context)
	// `tone` tints the icon chip (and, when set, the value) with a semantic hue;
	// `neutral` keeps the chip on the plain accent. Everything is token-driven.
	import type { Snippet } from 'svelte';
	import Card from '../atoms/Card.svelte';
	import Icon from '../atoms/Icon.svelte';
	import Tooltip from './Tooltip.svelte';

	let {
		label,
		value,
		unit,
		sub,
		icon,
		tone = 'neutral',
		// Tint the value itself with the tone (not just the chip).
		tintValue = false,
		// Theme-aware surface shade, forwarded to the composed Card so tiles can
		// opt into the same shade as sibling panels (no app-level :global override).
		surface = 'base',
		size = 'md',
		layout = 'card',
		href,
		external = false,
		onclick,
		segments,
		class: klass = '',
		// Raw SVG markup for a custom icon — passed through to `Icon` so any glyph
		// outside the registry can fill the chip.
		iconChildren,
		...rest
	}: {
		label: string;
		value: string | number;
		unit?: string;
		sub?: string;
		icon?: IconName;
		tone?: Tone;
		tintValue?: boolean;
		surface?: 'base' | 'raised' | 'sunken';
		/** `sm` is a dense tile (smaller value, tighter padding). */
		size?: 'sm' | 'md';
		/** Render the tile as a link / button with tap feedback. */
		href?: string;
		/** With `href`: new tab plus an arrow glyph after the label. */
		external?: boolean;
		onclick?: (e: MouseEvent | KeyboardEvent) => void;
		/** `inline` drops the Card and renders a single stat row. */
		layout?: 'card' | 'inline';
		/** Extra stats after the value, each with an optional Tooltip hint. */
		segments?: MetricSegment[];
		class?: string;
		iconChildren?: Snippet;
		[key: string]: unknown;
	} = $props();
</script>

{#snippet number()}
	<span class="metric-num">{#each String(value).split(/(?<=[,.\u2009\u202f' ])/) as part, i (i)}{#if i}<wbr />{/if}{part}{/each}</span>
{/snippet}

{#snippet segment(seg: MetricSegment)}
	{@const c = canonicalTone(seg.tone ?? 'neutral')}
	<span class="metric-seg metric-seg-{c}">
		{#if seg.icon}<Icon name={seg.icon} />{:else if seg.glyph}<span aria-hidden="true">{seg.glyph}</span>{/if}
		<span class="metric-seg-val">{seg.value}</span>
	</span>
{/snippet}

{#snippet segmentRow()}
	{#if segments?.length}
		<div class="metric-segments">
			{#each segments as seg, i (i)}
				{#if seg.hint}
					<Tooltip text={seg.hint}>{#snippet trigger()}{@render segment(seg)}{/snippet}</Tooltip>
				{:else}
					{@render segment(seg)}
				{/if}
			{/each}
		</div>
	{/if}
{/snippet}

{#if layout === 'inline'}
	<svelte:element
		this={href ? 'a' : onclick ? 'button' : 'div'}
		data-tsu="Metric"
		class="metric metric-inline metric-{canonicalTone(tone)} {tintValue ? 'metric-tint' : ''} {klass}"
		class:metric-sm={size === 'sm'}
		class:metric-tap={!!(href || onclick)}
		href={href || undefined}
		target={href && external ? '_blank' : undefined}
		rel={href && external ? 'noopener noreferrer' : undefined}
		type={!href && onclick ? 'button' : undefined}
		{onclick}
		{...rest}
	>
		<span class="metric-label">{label}{#if href && external}<Icon name="external" />{/if}</span>
		<span class="metric-value">
			{@render number()}
			{#if unit}<span class="metric-unit">{unit}</span>{/if}
		</span>
		{@render segmentRow()}
		{#if sub}<span class="metric-sub">{sub}</span>{/if}
	</svelte:element>
{:else}
<Card
	data-tsu="Metric"
	class="metric metric-{canonicalTone(tone)} {tintValue ? 'metric-tint' : ''} {size === 'sm' ? 'metric-sm' : ''} {klass}"
	padding={size === 'sm' ? 'sm' : undefined}
	{surface}
	as={href ? 'a' : onclick ? 'button' : 'div'}
	{href}
	target={href && external ? '_blank' : undefined}
	rel={href && external ? 'noopener noreferrer' : undefined}
	{onclick}
	tap={!!(href || onclick)}
	{...rest}
>
	<div class="metric-head">
		<span class="metric-label">{label}{#if href && external}<Icon name="external" />{/if}</span>
		{#if icon || iconChildren}
			<span class="metric-chip" aria-hidden="true">
				{#if iconChildren}
					<Icon name={icon}>{@render iconChildren()}</Icon>
				{:else}
					<Icon name={icon} />
				{/if}
			</span>
		{/if}
	</div>
	<div class="metric-value">
		{@render number()}
		{#if unit}<span class="metric-unit">{unit}</span>{/if}
	</div>
	{@render segmentRow()}
	{#if sub}<div class="metric-sub">{sub}</div>{/if}
</Card>
{/if}

<style>
	:global(.metric) {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
	}
	/* A button centres its text; the value is a flex row and stays at the start. */
	:global(button.metric) {
		text-align: start;
	}
	.metric-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--sp-2);
	}
	.metric-label {
		flex: 1 1 auto;
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
		font-family: var(--font-label);
		line-height: var(--lh-snug);
	}
	.metric-chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: var(--r-md);
		font-size: var(--fs-base);
		color: var(--accent-text);
		background: var(--accent-tint);
		border: 1px solid var(--accent-tint-strong);
	}
	:global(.metric-ok) .metric-chip {
		color: var(--ok-text);
		background: var(--ok-tint);
		border-color: var(--ok-tint-strong);
	}
	:global(.metric-warn) .metric-chip {
		color: var(--warn-text);
		background: var(--warn-tint);
		border-color: var(--warn-tint-strong);
	}
	:global(.metric-danger) .metric-chip {
		color: var(--danger-text);
		background: var(--danger-tint);
		border-color: var(--danger-tint-strong);
	}
	:global(.metric-info) .metric-chip {
		color: var(--info-text);
		background: var(--info-tint);
		border-color: var(--info-tint-strong);
	}
	.metric-value {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--sp-1);
		font-family: var(--font-numeric);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-none);
	}
	.metric-num {
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: var(--fs-2xl);
		font-weight: var(--fw-semibold);
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	:global(.metric-tint) .metric-num {
		color: var(--accent-text);
	}
	:global(.metric-ok.metric-tint) .metric-num {
		color: var(--ok-text);
	}
	:global(.metric-warn.metric-tint) .metric-num {
		color: var(--warn-text);
	}
	:global(.metric-danger.metric-tint) .metric-num {
		color: var(--danger-text);
	}
	:global(.metric-info.metric-tint) .metric-num {
		color: var(--info-text);
	}
	.metric-unit {
		font-size: var(--fs-sm);
		font-weight: var(--fw-normal);
		color: var(--text-muted);
	}
	.metric-sub {
		font-size: var(--fs-xs);
		color: var(--text-muted);
		line-height: var(--lh-snug);
	}
	:global(.metric-sm) .metric-num {
		font-size: var(--fs-lg);
	}
	:global(.metric-sm) .metric-chip {
		width: 1.5rem;
		height: 1.5rem;
		font-size: var(--fs-sm);
	}
	.metric-inline {
		flex-direction: row;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--sp-2) var(--sp-3);
		min-width: 0;
	}
	.metric-inline .metric-num {
		font-size: var(--fs-base);
	}
	.metric-inline.metric-tap {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	@media (hover: hover) and (pointer: fine) {
		.metric-inline.metric-tap:hover .metric-label {
			color: var(--text);
		}
	}
	.metric-inline.metric-tap:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	.metric-segments {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--sp-1) var(--sp-3);
		font-family: var(--font-numeric);
		font-variant-numeric: tabular-nums;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.metric-seg {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
	.metric-seg-ok {
		color: var(--ok-text);
	}
	.metric-seg-warn {
		color: var(--warn-text);
	}
	.metric-seg-danger {
		color: var(--danger-text);
	}
	.metric-seg-info {
		color: var(--info-text);
	}
	.metric-seg-accent {
		color: var(--accent-text);
	}
</style>
