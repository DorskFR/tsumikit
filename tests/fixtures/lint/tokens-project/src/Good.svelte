<script lang="ts">
	import { Stack, Cluster, AutoGrid } from '@dorsk/tsumikit';
	import { Stack as Pile } from './pile';
	let { tone = 'ok', wide = false } = $props();
	const caption = 'Each swatch paints var(--token) live in the current theme';
	const ink = $derived(wide ? 'var(--brand-ink)' : 'var(--text)');
</script>

<!-- var(--in-a-comment) -->
<p>Use var(--in-text) for that.</p>
<Stack gap="var(--sp-3)" style="color: {ink}">{caption}</Stack>
<Stack gap="0"><Cluster gap="0.5rem" /></Stack>
<Cluster gap="var(--sp-1) var(--sp-3)" />
<AutoGrid gap={wide ? 'var(--sp-4)' : '4px'} />
<Stack gap="calc(var(--sp-2) + 1px)" />
<Stack gap="inherit" />
<Pile gap="md" />
<div class="good" style="--local-pad: 4px" style:--row={2} style:color="var(--{tone}-text)"></div>
{#each [1, 2] as i (i)}<i style="--lane-{i}: 1"></i>{/each}

<style>
	.good {
		/* var(--in-a-css-comment) */
		padding: var(--local-pad);
		width: var(--app-rail);
		order: var(--row);
		opacity: var(--meter-value);
		margin: var(--not-defined, 0);
		flex-grow: var(--lane-1);
		border-radius: var(--r-md);
	}
</style>
