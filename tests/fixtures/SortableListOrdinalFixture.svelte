<script lang="ts">
	import SortableList from '../../src/lib/components/molecules/SortableList.svelte';

	const items = ['Freeze writes', 'Snapshot volume', 'Unfreeze writes'];
</script>

<div style="width: 360px">
	<SortableList {items} key={(s) => s} name={(s) => s} label="Runbook" numbered>
		{#snippet row(s)}<span class="label">{s}</span>{/snippet}
	</SortableList>
</div>
