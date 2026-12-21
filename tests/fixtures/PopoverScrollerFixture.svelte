<script lang="ts">
	import Popover from '../../src/lib/components/molecules/Popover.svelte';

	let { items = 30 }: { items?: number } = $props();
</script>

<div class="row">
	<Popover label="Reviewers" variant="default" size="sm" placement="bottom-end" panelClass="scroller">
		{#snippet trigger()}Reviewers{/snippet}
		<input type="search" aria-label="Filter" />
		<ul class="list">
			{#each { length: items }, i (i)}
				<li><label><input type="checkbox" /> Person {i + 1}</label></li>
			{/each}
		</ul>
		<div class="act">
			<button type="button">Cancel</button>
			<button type="button">Apply</button>
		</div>
	</Popover>
</div>
<div class="tail"></div>

<style>
	.row {
		display: flex;
		justify-content: flex-end;
		padding: 45vh var(--sp-3) 0;
	}
	.tail {
		height: 200vh;
	}
	:global(.scroller:popover-open) {
		display: flex;
	}
	:global(.scroller) {
		flex-direction: column;
		gap: var(--sp-2);
		width: 300px;
		max-height: min(70vh, 520px);
	}
	:global(.scroller .list) {
		flex: 1 1 auto;
		min-height: 0;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}
	:global(.scroller .act) {
		display: flex;
		justify-content: flex-end;
		gap: var(--sp-2);
	}
</style>
