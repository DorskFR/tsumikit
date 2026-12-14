<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card, Icon, Text } from '@dorsk/tsumikit';

	let {
		good,
		bad,
		goodNote,
		badNote,
	}: {
		good: Snippet;
		bad: Snippet;
		goodNote: string;
		badNote: string;
	} = $props();
</script>

<ul class="pair">
	<Card as="li" surface="raised" border="none" padding="md">
		<div class="side">
			<Text variant="eyebrow" tone="ok" class="verdict"><Icon name="check" size={14} /> Do</Text>
			<div class="live">{@render good()}</div>
			<Text variant="caption" tone="muted" class="note">{goodNote}</Text>
		</div>
	</Card>
	<Card as="li" surface="sunken" border="none" padding="md">
		<div class="side">
			<Text variant="eyebrow" tone="danger" class="verdict"><Icon name="x" size={14} /> Don't</Text>
			<div class="live">{@render bad()}</div>
			<Text variant="caption" tone="muted" class="note">{badNote}</Text>
		</div>
	</Card>
</ul>

<style>
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--sp-4);
		margin: var(--sp-4) 0 0;
		padding: 0;
		list-style: none;
	}
	.side {
		display: grid;
		grid-template-columns: 3.5rem minmax(0, 1fr);
		gap: var(--sp-3);
		align-content: start;
		min-inline-size: 0;
	}
	.side :global(.verdict) {
		grid-row: 1 / span 2;
		align-self: stretch;
		display: flex;
		align-items: flex-start;
		gap: var(--sp-1);
		padding-block-start: var(--sp-1);
	}
	.side :global(.note) {
		grid-column: 2;
	}
	.live {
		display: grid;
		gap: var(--sp-2);
		align-content: start;
		min-inline-size: 0;
	}
</style>
