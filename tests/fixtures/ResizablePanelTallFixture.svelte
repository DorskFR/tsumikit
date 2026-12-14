<script lang="ts">
	import ResizablePanel from '../../src/lib/components/layouts/ResizablePanel.svelte';

	let { handlePlacement = 'bottom' }: { handlePlacement?: 'top' | 'bottom' } = $props();
</script>

<div style="height: 16rem; display: grid">
	<ResizablePanel label="Files" width={240} persistCollapsed={false} {handlePlacement}>
		{#snippet panel()}
			{#each Array(12) as _, i (i)}<p class="probe-row" style="margin: 0; height: 2.75rem">Row {i + 1}</p>{/each}
		{/snippet}
		<p>Main</p>
	</ResizablePanel>
</div>
