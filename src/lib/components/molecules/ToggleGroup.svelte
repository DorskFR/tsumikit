<script lang="ts">
	// A labelled row of independent on/off chips ("quick actions"): each option is
	// a `Toggle` with `aria-pressed` and its own tone. For one choice out of many
	// use `SegmentedControl`; for a checkable list in a popover, `Menu` with
	// `pressed` items.
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import type { IconName } from '#lib/components/atoms/Icon.svelte';
	import type { Tone } from '#lib/tone.js';
	import Toggle from './Toggle.svelte';

	export interface ToggleGroupItem {
		value: string;
		label: string;
		icon?: IconName;
		/** Tint of the pressed chip. */
		tone?: Tone;
		disabled?: boolean;
	}

	type Own = {
		items: ToggleGroupItem[];
		/** Values of the pressed options, in `items` order. */
		value?: string[];
		/** Accessible name of the group. */
		label: string;
		onchange?: (value: string[], item: ToggleGroupItem) => void;
		size?: 'sm' | 'md';
		pill?: boolean;
		/** Every option takes the same width; `false` keeps intrinsic widths and wraps. */
		equal?: boolean;
		disabled?: boolean;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		class?: string;
	};

	let {
		items,
		value = $bindable([]),
		label,
		onchange,
		size = 'sm',
		pill = false,
		equal = true,
		disabled = false,
		sound = true,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();

	function flip(item: ToggleGroupItem) {
		const on = !value.includes(item.value);
		const next = items
			.filter((i) => (i.value === item.value ? on : value.includes(i.value)))
			.map((i) => i.value);
		value = next;
		onchange?.(next, item);
	}
</script>

<div
	role="group"
	aria-label={label}
	{...rest}
	data-tsu="ToggleGroup"
	class="toggle-group {klass}"
	class:equal
	class:md={size === 'md'}
>
	{#each items as item (item.value)}
		<Toggle
			pressed={value.includes(item.value)}
			tone={item.tone ?? 'accent'}
			{size}
			{pill}
			{sound}
			grow={equal}
			disabled={disabled || item.disabled}
			onclick={() => flip(item)}
		>
			{#if item.icon}<Icon name={item.icon} />{/if}{item.label}
		</Toggle>
	{/each}
</div>

<style>
	.toggle-group {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1-5);
		min-width: 0;
	}
	.toggle-group.equal {
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
	}
	/* A consumer reset such as `.panel .row button { padding: 0 }` outranks the
	   chip's own rule, so the group restates its inline padding one class higher. */
	.toggle-group :global([data-tsu='Toggle']) {
		padding-inline: var(--control-px-sm);
	}
	.toggle-group.md :global([data-tsu='Toggle']) {
		padding-inline: var(--control-px-md);
	}
</style>
