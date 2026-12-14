<script lang="ts">
	import type { ControlSize } from '#lib/size.js';
	// ───────────────────────────────────────────────────────────────────────
	// FilterSearchBar organism — a YouTrack-style structured search bar.
	//
	// The textual query IS the single source of truth: the bar is a small query
	// language, so a user can type `artist:"Daft Punk" AND year>=2000` by hand
	// (pure-code mode) OR build it entirely from the context-aware dropdown
	// (visual helper mode). Both edit the same string.
	//
	// This is now a THIN composition over the headless `FilterInput` primitive:
	// FilterInput owns the input, parse/suggest, the dropdown and the caret edit
	// helpers; FilterSearchBar adds the below-bar removable chips (`filters(ast)`)
	// and forwards onchange/onsubmit. Everything project-specific is INJECTED via
	// `schema` (with per-field async `ValueProvider`s).
	// ───────────────────────────────────────────────────────────────────────
	import type { AnchorAttributes } from '#lib/anchor.js';
	import Badge from '#lib/components/atoms/Badge.svelte';
	import FilterInput from '#lib/components/molecules/FilterInput.svelte';
	import type { Query } from '#lib/query/ast.js';
	import { findField, operatorById, type Schema } from '#lib/query/schema.js';

	let {
		schema,
		value = $bindable(''),
		placeholder = 'artist:"Daft Punk" AND year>=2000',
		showChips = true,
		autoQuote = true,
		size = 'md',
		shape = 'square',
		surface = 'base',
		font = 'mono',
		hotkey,
		showHotkey = false,
		grow = false,
		onchange,
		onsubmit,
		class: klass = '',
		style: styleProp = '',
		...rest
	}: AnchorAttributes & Own = $props();

	type Own = {
		schema: Schema;
		/** The raw textual query (two-way bindable). */
		value?: string;
		placeholder?: string;
		/** Render the parsed, removable filter chips under the bar. */
		showChips?: boolean;
		/**
		 * When a string field's value step opens (`title:`), auto-insert a `""`
		 * pair with the caret inside so multi-word values stay together; Tab exits
		 * the quotes. Set false for bare typing where spaces split the value.
		 */
		autoQuote?: boolean;
		/** Forwarded to FilterInput. */
		size?: ControlSize;
		shape?: 'square' | 'pill';
		surface?: 'base' | 'raised' | 'sunken';
		/** `sans` renders the typed text and placeholder in `--font-sans`; chip values use `--font-numeric`. */
		font?: 'mono' | 'sans';
		hotkey?: string;
		showHotkey?: boolean;
		grow?: boolean;
		/** Fires the parsed AST on every change — feed this to your backend. */
		onchange?: (query: Query, raw: string) => void;
		/** Fires on Enter / clear / chip-remove with the raw query string. */
		onsubmit?: (value: string) => void;
		class?: string;
		style?: string;
	};

	function labelFor(fieldName: string): string {
		return findField(schema, fieldName)?.label ?? fieldName;
	}
</script>

<FilterInput
	{...rest}
	{schema}
	bind:value
	{placeholder}
	{autoQuote}
	{size}
	{shape}
	{surface}
	{font}
	{hotkey}
	{showHotkey}
	{grow}
	{onchange}
	{onsubmit}
	class={klass}
	style={styleProp}
>
	{#snippet below({ filters: chips, text, remove })}
		{#if showChips && (chips.length || text)}
			<div class="fsb__chips">
				{#each chips as f (f.span[0])}
					<Badge
						tone="info"
						truncate
						title="{labelFor(f.field)} {operatorById(f.op)?.label} {f.values.join(', ') || '∅'}"
						removable
						onremove={() => remove(f.span)}
					>
						<span class="fsb__chip-field">{labelFor(f.field)}</span>
						<span class="fsb__chip-op">{operatorById(f.op)?.label}</span>
						<span class="fsb__chip-val">{f.values.join(', ') || '∅'}</span>
					</Badge>
				{/each}
				{#if text}
					<Badge tone="neutral" truncate title="text {text}">
						<span class="fsb__chip-op">text</span>
						<span class="fsb__chip-val">{text}</span>
					</Badge>
				{/if}
			</div>
		{/if}
	{/snippet}
</FilterInput>

<style>
	.fsb__chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
	}
	@media (pointer: coarse) {
		.fsb__chips {
			row-gap: var(--sp-3);
		}
	}
	.fsb__chip-field {
		font-weight: var(--fw-semibold);
	}
	.fsb__chip-op {
		font-style: italic;
		margin: 0 var(--sp-1);
	}
	.fsb__chip-val {
		font-family: var(--font-numeric);
		font-variant-numeric: tabular-nums;
	}
</style>
