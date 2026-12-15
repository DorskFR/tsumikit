<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// Text-size control: the text-size icon trigger opens a popover with a stepped slider
	// across SCALE_LEVELS. Drives --fs-scale (text only), chrome stays fixed.
	// Everything inside the popover is sized in plain rem, never --fs-*: if the
	// panel rescaled with the page the slider would move under the pointer
	// mid-drag and oscillate between steps.
	import type { ComponentProps } from 'svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import Popover from '#lib/components/molecules/Popover.svelte';
	import Slider from '#lib/components/atoms/Slider.svelte';
	import { fontScale, SCALE_LEVELS } from '#lib/stores/fontscale.svelte.js';

	type TriggerChrome = Pick<
		ComponentProps<typeof Popover>,
		'variant' | 'tone' | 'size' | 'box' | 'pill' | 'control' | 'block' | 'bare' | 'hitArea' | 'placement' | 'disabled'
	>;

	let {
		box = 'md',
		placement = 'bottom-end',
		variant,
		tone,
		size,
		pill,
		control,
		block,
		bare,
		hitArea,
		disabled,
		class: klass = '',
		style: styleProp = '',
	}: TriggerChrome & { class?: string; style?: string } = $props();

	const index = $derived(Math.max(0, SCALE_LEVELS.findIndex((l) => l.id === fontScale.levelId)));
	const level = $derived(SCALE_LEVELS[index]);
	const set = (i: number) => fontScale.set(SCALE_LEVELS[Math.max(0, Math.min(SCALE_LEVELS.length - 1, i))].id);
</script>

<Popover
	label={kitLabel('textSize')}
	{placement}
	{box}
	{variant}
	{tone}
	{size}
	{pill}
	{control}
	{block}
	{bare}
	{hitArea}
	{disabled}
	triggerClass={klass}
	style={styleProp}
>
	{#snippet trigger()}<span class="glyph" data-tsu="FontScalePicker" title={kitLabel('textSizeValue', level.label)} aria-hidden="true"><Icon name="text-size" /></span>{/snippet}
	<div class="panel">
		<div class="row">
			<!-- tsumikit-lint-ignore no-raw-control -- the small-a end cap of the scale slider -->
			<button type="button" class="end small" aria-label={kitLabel('smallerText')} onclick={() => set(index - 1)}>a</button>
			<Slider
				value={index}
				min={0}
				max={SCALE_LEVELS.length - 1}
				step={1}
				ticks
				label={kitLabel('textSize')}
				aria-valuetext={level.label}
				oninput={(e) => set(Number((e.currentTarget as HTMLInputElement).value))}
			/>
			<!-- tsumikit-lint-ignore no-raw-control -- the large-A end cap of the scale slider -->
			<button type="button" class="end large" aria-label={kitLabel('largerText')} onclick={() => set(index + 1)}>A</button>
		</div>
		<div class="caption" aria-live="polite">{level.label} · {Math.round(level.value * 100)}%</div>
	</div>
</Popover>

<style>
	.glyph {
		display: inline-flex;
		font-size: 1.125rem;
	}
	.panel {
		width: min(15rem, calc(100vw - var(--sp-6)));
		box-sizing: border-box;
		overflow: hidden;
		font-size: 0.875rem;
		line-height: var(--lh-snug);
		padding: var(--sp-2) var(--sp-3);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
	}
	.row > :global(.slider) {
		flex: 1 1 0;
		min-width: 0;
	}
	.end {
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--text-muted);
		font-family: inherit;
		font-weight: var(--fw-bold);
		line-height: var(--lh-none);
		cursor: pointer;
		transition:
			background-color var(--dur-fast) ease,
			color var(--dur-fast) ease,
			scale var(--dur-fast) var(--ease-out);
	}
	.end:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.end:active {
		transition-duration: var(--dur-fast), var(--dur-fast), var(--dur-press);
		scale: var(--press-scale-sm);
	}
	@media (hover: hover) and (pointer: fine) {
		.end:hover {
			background: var(--bg-elevated-2);
			color: var(--text);
		}
	}
	.small {
		font-size: 0.75rem;
	}
	.large {
		font-size: 1.125rem;
	}
	.caption {
		margin-top: var(--sp-1);
		text-align: center;
		font-size: 0.75rem;
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
