<script lang="ts">
	import Artwork from '#lib/components/atoms/Artwork.svelte';

	let {
		sizes = ['24px', '32px', '40px', '48px', '64px', '80px', '104px', '128px', '200px'],
		seeds = ['Low Tide', 'Oro Valley', 'June Hollow', 'Mariana Wells', 'Wide Woods'],
		aspect = '1/1'
	}: { sizes?: string[]; seeds?: string[]; aspect?: string } = $props();
</script>

{#each seeds as seed (seed)}
	<div class="row">
		{#each sizes as size (size)}
			<Artwork alt={seed} {size} {aspect} radius="sm" />
		{/each}
	</div>
{/each}

<style>
	.row {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-block-end: 8px;
	}
</style>
