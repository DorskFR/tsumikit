<script lang="ts">
	import Popover from '../../src/lib/components/molecules/Popover.svelte';

	let { rows = 0 }: { rows?: number } = $props();
</script>

<div class="row">
	<Popover label="Owners" variant="default" size="sm">
		{#snippet trigger()}Owners{/snippet}
		{#if rows === 0}
			<p>Loading…</p>
		{:else}
			<ul>
				{#each { length: rows }, i (i)}
					<li>Owner {i}: platform reliability on-call rotation, eu-west-1</li>
				{/each}
			</ul>
		{/if}
	</Popover>
</div>

<style>
	.row {
		display: flex;
		justify-content: flex-end;
		padding: 55vh var(--sp-3) 0;
	}
	li {
		white-space: nowrap;
	}
</style>
