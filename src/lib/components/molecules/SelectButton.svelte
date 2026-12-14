<script lang="ts">
	// An icon/glyph button with a native <select> overlaid transparently on top:
	// it gets the platform dropdown UI while keeping the compact icon-button
	// affordance. Used by the header font-size + theme pickers and the drawer
	// font-size picker (CCT-250 #5 / CCT-297 #11). Composes the Button primitive
	// for the base look.
	import type { Snippet } from 'svelte';
	import Button from '#lib/components/atoms/Button.svelte';
	import Icon, { type IconName } from '#lib/components/atoms/Icon.svelte';
	import Select from '#lib/components/atoms/Select.svelte';
	import { playSound } from '#lib/sound.js';

	type Option = { value: string; label: string };

	let {
		glyph,
		icon,
		iconChildren,
		variant = 'square',
		active = false,
		label,
		title,
		value,
		options,
		groups,
		onchange,
		box,
		hitArea = 'auto',
		grow = false,
		shrink = true,
		block = false,
		sound = true,
		disabled = false,
		class: klass = '',
		...rest
	}: {
		// Visible content of the button (a letter like "A" or an emoji icon).
		glyph?: string;
		/** Registry glyph, used instead of `glyph`. */
		icon?: IconName;
		/** Raw SVG children for an off-registry glyph. */
		iconChildren?: Snippet;
		/** `row` is a full-width, left-aligned row showing `label` beside the glyph
		 *  (overflow menus); `square` is the compact icon box. */
		variant?: 'square' | 'row';
		/** Accent tint when the picker's current value is "on". */
		active?: boolean;
		label: string;
		/** Fill the free space of a flex row (`flex: 1 1 0`). */
		grow?: boolean;
		/** `false` pins the box (`flex: none`) so a flex row cannot squeeze it. */
		shrink?: boolean;
		/** Full-width block. */
		block?: boolean;
		title?: string;
		value: string;
		// Flat option list. Ignored when `groups` is given.
		options?: Option[];
		// Sectioned options, rendered as native <optgroup> blocks (TSU-1). Used by
		// the theme picker to split light/dark; falls back to `options` otherwise.
		groups?: { label: string; options: Option[] }[];
		onchange: (value: string) => void;
		// Shared square box scale (`--box-xs/sm/md/lg`); default is the 2.25rem icon box.
		box?: 'xs' | 'sm' | 'md' | 'lg';
		hitArea?: 'auto' | 'compact';
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		disabled?: boolean;
		class?: string;
		[key: string]: unknown;
	} = $props();

	function change(e: Event) {
		playSound('click', sound);
		onchange((e.currentTarget as HTMLSelectElement).value);
	}
</script>

<!-- The wrapper (owned here, so styled scoped) is the positioning context that
     clips the transparent overlaid <select>; the inert icon Button is the face
     behind it, so the select is the only focusable control. -->
<span
	class="select-button {klass}"
	class:row={variant === 'row'}
	class:active
	class:disabled
	data-tsu="SelectButton"
	{...rest}
	class:grow={grow}
	class:no-shrink={!shrink}
	class:block={block || variant === 'row'}
>
	<Button variant="ghost" icon={variant === 'square'} block={variant === 'row'} {box} {hitArea} inert tabindex={-1}>
		<span aria-hidden="true" class="sb-glyph">
			{#if iconChildren}<Icon>{@render iconChildren()}</Icon>{:else if icon}<Icon name={icon} />{:else}{glyph}{/if}
		</span>
		{#if variant === 'row'}<span aria-hidden="true" class="sb-label">{label}</span>{/if}
	</Button>
	<Select
		variant="ghost"
		aria-label={label}
		{title}
		{value}
		{disabled}
		onchange={change}
	>
		{#if groups}
			{#each groups as g, i (`${i}:${g.label}`)}
				<optgroup label={g.label}>
					{#each g.options as o (o.value)}
						<option value={o.value}>{o.label}</option>
					{/each}
				</optgroup>
			{/each}
		{:else}
			{#each options ?? [] as o (o.value)}
				<option value={o.value}>{o.label}</option>
			{/each}
		{/if}
	</Select>
</span>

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
	.select-button {
		position: relative;
		display: inline-flex;
		overflow: hidden;
		border-radius: var(--r-md);
		font-weight: var(--fw-bold);
	}
	.select-button.active {
		color: var(--accent);
	}
	.select-button.disabled {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
	/* The inert face takes no pointer events: mirror ghost hover, press and the
	   focus ring from the select overlaying it. */
	.select-button:active :global(.btn-ghost) {
		transition:
			background var(--dur-fast) ease,
			border-color var(--dur-fast) ease,
			box-shadow var(--dur-fast) ease,
			color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			filter var(--dur-fast) ease,
			translate var(--dur-fast) var(--ease-out),
			scale var(--dur-press) var(--ease-out);
		scale: var(--press-scale-sm);
	}
	.select-button.disabled:active :global(.btn-ghost) {
		scale: none;
	}
	.select-button:has(:focus-visible) {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	@media (hover: hover) and (pointer: fine) {
		.select-button:not(.disabled):hover :global(.btn-ghost) {
			background: var(--bg-elevated-2);
		}
	}
	.select-button.row :global(.btn) {
		min-width: 0;
		justify-content: flex-start;
		gap: var(--sp-2);
		width: 100%;
		font-weight: var(--fw-semibold);
	}
	/* A row label wider than the row ends in an ellipsis; the select keeps
	   the full label as its accessible name. */
	.sb-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		line-height: var(--lh-normal);
	}
	.sb-glyph {
		display: inline-flex;
		align-items: center;
	}
</style>
