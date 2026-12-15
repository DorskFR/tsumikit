<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import type { ComponentProps } from 'svelte';
	import SegmentedControl, { type SegmentOption } from '#lib/components/molecules/SegmentedControl.svelte';
	import { browser } from '#lib/env.js';
	import { theme } from '#lib/stores/theme.svelte.js';
	import { LOOKS, type LookId } from '#lib/theme-mode.js';

	let {
		looks,
		experimental = true,
		experimentalLabel = kitLabel('experimental'),
		label = kitLabel('look'),
		size = 'md',
		control,
		block,
		scroll,
		sound,
		onchange,
		class: klass = '',
	}: Pick<ComponentProps<typeof SegmentedControl>, 'size' | 'control' | 'block' | 'scroll' | 'sound'> & {
		/** Restrict and order the offered looks; defaults to every registered look. */
		looks?: readonly LookId[];
		/** Offer looks whose status is `experimental`. */
		experimental?: boolean;
		/** Badge on experimental looks; empty hides it. */
		experimentalLabel?: string;
		label?: string;
		onchange?: (look: LookId) => void;
		class?: string;
	} = $props();

	const options = $derived(
		(looks ?? LOOKS.map((l) => l.id)).flatMap((id) => {
			const l = LOOKS.find((x) => x.id === id);
			const beta = l?.status === 'experimental';
			if (!l || (beta && !experimental)) return [];
			return [{ value: l.id, label: l.label }];
		})
	);
	const tagged = new Set<string>(LOOKS.filter((l) => l.status === 'experimental').map((l) => l.id));
</script>

{#snippet option(o: SegmentOption)}
	<span class="look" data-look-option={o.value}>
		<span class="name">{o.label}</span>{#if experimentalLabel && tagged.has(o.value)}<span class="tag">{experimentalLabel}</span>{/if}
	</span>
{/snippet}

<SegmentedControl
	{options}
	value={browser ? theme.look : undefined}
	onchange={(v) => {
		theme.setLook(v);
		onchange?.(theme.look);
	}}
	{label}
	{size}
	{control}
	{block}
	{scroll}
	{sound}
	class="look-picker {klass}"
	{option}
/>

<style>
	.look {
		display: inline-block;
		min-width: 0;
		white-space: nowrap;
	}
	:global(.seg-block) .look {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* Prerendered markup selects nothing; until hydration the look prepainted on <html> shows as selected. */
	:global(:root:not([data-look]) .look-picker:not(:has(.selected)) .seg-item:has(> [data-look-option='default'])),
	:global(:root[data-look='depth'] .look-picker:not(:has(.selected)) .seg-item:has(> [data-look-option='depth'])),
	:global(:root[data-look='tactile'] .look-picker:not(:has(.selected)) .seg-item:has(> [data-look-option='tactile'])),
	:global(:root[data-look='editorial'] .look-picker:not(:has(.selected)) .seg-item:has(> [data-look-option='editorial'])) {
		color: var(--text);
		background: var(--thumb-fill);
		box-shadow: var(--thumb-shadow);
	}
	:global(:root[data-look='editorial'] .look-picker:not(:has(.selected)) .seg-item:has(> [data-look-option='editorial'])) {
		color: var(--bg);
	}
	.tag {
		margin-inline-start: var(--sp-1);
		padding: 0 var(--sp-1);
		border: 1px solid currentColor;
		border-radius: var(--r-pill);
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-tight);
	}
</style>
