<script lang="ts">
	import Card from '#lib/components/atoms/Card.svelte';
	import Text from '#lib/components/atoms/Text.svelte';
</script>

<div class="list">
	<Card row interactive padding="sm" border="none" tone="attention" gap="var(--sp-1)">
		<Text weight="semibold">deploy-api</Text>
		<Text size="sm" tone="muted">Needs input</Text>
	</Card>
</div>

<style>
	.list {
		display: grid;
		max-width: 24rem;
		background: var(--border);
		padding: 1px;
	}
</style>
