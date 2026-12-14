<script lang="ts">
	import AutoGrid from '../../src/lib/components/layouts/AutoGrid.svelte';
	import Card from '../../src/lib/components/atoms/Card.svelte';
	import Text from '../../src/lib/components/atoms/Text.svelte';

	const entries = [
		{ name: 'Badge', description: 'Short label.' },
		{ name: 'DataTable', description: 'Sortable, selectable rows with sticky headers, row actions, a loading state, an empty state and a stacked layout on phones.' },
		{ name: 'Dot', description: 'Status dot.' },
		{ name: 'Gauge', description: 'A ring or segmented meter for one value out of a known range, with a label for screen readers.' }
	];
</script>

<div style="width: 844px">
	<AutoGrid min="16rem" gap="var(--sp-3)" align="stretch">
		{#each entries as entry (entry.name)}
			<Card as="a" href="#{entry.name}" padding="sm" gap="var(--sp-1)" class="demo-index__card">
				<Text weight="semibold">{entry.name}</Text>
				<Text as="p" size="sm" tone="muted">{entry.description}</Text>
			</Card>
		{/each}
	</AutoGrid>
</div>
