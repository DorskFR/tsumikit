<script lang="ts">
	import Popover from '../../src/lib/components/molecules/Popover.svelte';

	let { top = '50vh', items = 40 }: { top?: string; items?: number } = $props();
</script>

<div class="row" style:padding-top={top}>
	<Popover label="Owners" variant="default" size="sm">
		{#snippet trigger()}Owners{/snippet}
		<ul>
			{#each { length: items }, i (i)}
				<li><button type="button">Owner {i + 1}</button></li>
			{/each}
		</ul>
	</Popover>
</div>
<div class="tail"></div>

<style>
	.row {
		display: flex;
		padding-inline: var(--sp-3);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		width: 100%;
		min-height: var(--touch-target);
		text-align: start;
	}
	.tail {
		height: 200vh;
	}
</style>
