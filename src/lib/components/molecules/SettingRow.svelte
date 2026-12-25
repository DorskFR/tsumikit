<script lang="ts">
	// One setting per row: what it is on the left, its control on the right. A stack of
	// them is the body of a small settings panel, all rows alike whatever their control.
	// With `value` the row shows it beside a chevron and is itself the trigger: put a
	// `<Select variant="ghost">` in it, which then covers the whole row.
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '#lib/components/atoms/Icon.svelte';

	type Own = {
		label: string;
		/** Muted second line under the label. */
		hint?: string;
		/** The chosen value as text, for a row that is covered by a ghost `Select`. */
		value?: string;
		class?: string;
		style?: string;
		/** The control: a `Switch`, a small `Button`, a ghost `Select`. */
		children?: Snippet;
	};

	let {
		label,
		hint,
		value,
		class: klass = '',
		style: styleProp = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();
</script>

<div {...rest} data-tsu="SettingRow" class="srow {klass}" class:srow-value={value !== undefined} style={styleProp}>
	<span class="srow-text">
		<span class="srow-label">{label}</span>
		{#if hint}<span class="srow-hint">{hint}</span>{/if}
	</span>
	{#if value !== undefined}
		<span class="srow-chosen" aria-hidden="true"><span class="srow-cut">{value}</span><Icon name="chevron-down" /></span>
	{/if}
	{#if children}{@render children()}{/if}
</div>

<style>
	.srow {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		min-height: var(--control-height);
		padding: var(--sp-1) var(--sp-3);
		border-radius: var(--r-sm);
		font-size: var(--fs-sm);
	}
	@media (pointer: coarse) {
		.srow {
			min-height: var(--touch-target);
			font-size: var(--fs-base);
		}
	}
	.srow-text {
		display: flex;
		flex: none;
		flex-direction: column;
		max-width: 100%;
	}
	.srow-label {
		overflow-wrap: anywhere;
	}
	.srow-hint {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	.srow-chosen {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--sp-1);
		min-width: 0;
		color: var(--text-muted);
	}
	.srow-cut {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.srow-value:focus-within {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	@media (hover: hover) and (pointer: fine) {
		.srow-value:hover {
			background: var(--bg-elevated-2);
		}
	}
</style>
