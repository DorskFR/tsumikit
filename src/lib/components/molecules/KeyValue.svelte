<script lang="ts" module>
	import type { Snippet } from 'svelte';

	import type { Tone } from '#lib/tone.js';
	export type KeyValueTone = Tone;

	export interface KeyValueRow {
		label: string;
		value: string | number | Snippet;
		mono?: boolean;
		tone?: KeyValueTone;
		hint?: string;
	}
</script>

<script lang="ts">
	// Label/value grid as a semantic <dl>: one or two label+value column pairs,
	// values optionally mono / toned, with a faint hint line under the value.
	import Text from '../atoms/Text.svelte';

	const TEXT_TONE = {
		neutral: 'default',
		ok: 'success',
		warn: 'warn',
		danger: 'danger',
		info: 'accent',
		success: 'success',
		accent: 'accent',
	} as const;

	let {
		rows,
		columns = 1,
		dense = false,
		align = 'start',
		class: klass = '',
		...rest
	}: {
		rows: KeyValueRow[];
		columns?: 1 | 2;
		dense?: boolean;
		align?: 'start' | 'end';
		class?: string;
		[key: string]: unknown;
	} = $props();
</script>

<dl
	data-tsu="KeyValue"
	class="kv {klass}"
	class:kv-cols-2={columns === 2}
	class:kv-dense={dense}
	class:kv-align-end={align === 'end'}
	{...rest}
>
	{#each rows as row, i (i)}
		<div class="kv-row">
			<dt class="kv-label">{row.label}</dt>
			<dd class="kv-value">
				{#if typeof row.value === 'function'}
					{@render row.value()}
				{:else}
					<Text
						tone={TEXT_TONE[row.tone ?? 'neutral']}
						variant={row.mono ? 'code' : undefined}
						numeric={typeof row.value === 'number'}
					>
						{row.value}
					</Text>
				{/if}
				{#if row.hint}
					<Text as="div" variant="caption" class="kv-hint">{row.hint}</Text>
				{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	.kv {
		display: grid;
		grid-template-columns: fit-content(40%) minmax(0, 1fr);
		column-gap: var(--sp-4);
		row-gap: var(--sp-2);
		margin: 0;
		font-size: var(--fs-sm);
	}
	/* Each pair is its own two-column grid and the pairs flow into as many
	   em-sized columns as fit, so the layout folds to one column on a narrow
	   screen or under enlarged text without a container query. */
	.kv-cols-2 {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, max(12em, calc((100% - var(--sp-4)) / 2))), 1fr));
	}
	.kv-dense {
		row-gap: var(--sp-1);
		column-gap: var(--sp-3);
		font-size: var(--fs-xs);
	}
	.kv-row {
		display: contents;
	}
	.kv-cols-2 .kv-row {
		display: grid;
		grid-template-columns: minmax(min-content, 2fr) minmax(0, 3fr);
		column-gap: var(--sp-4);
		align-items: baseline;
	}
	.kv-cols-2.kv-dense .kv-row {
		column-gap: var(--sp-3);
	}
	.kv-label {
		color: var(--text-muted);
		font-weight: var(--fw-semibold);
	}
	.kv-value {
		margin: 0;
		min-width: 0;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.kv-align-end .kv-value {
		text-align: end;
	}
	.kv-value :global(.kv-hint) {
		margin-top: var(--sp-1);
	}
</style>
