<script lang="ts">
	import ResizablePanel from '../../src/lib/components/layouts/ResizablePanel.svelte';

	let { side = 'left', collapsed = false }: { side?: 'left' | 'right'; collapsed?: boolean } = $props();
</script>

<ResizablePanel {side} {collapsed} label="Sessions" width={280} persistCollapsed={false}>
	{#snippet panel()}<p>Panel</p>{/snippet}
	<p class="probe-main">Main content</p>
</ResizablePanel>
