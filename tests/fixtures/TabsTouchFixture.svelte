<script lang="ts">
	import IconButton from '../../src/lib/components/molecules/IconButton.svelte';
	import Tabs from '../../src/lib/components/molecules/Tabs.svelte';

	let { which }: { which: string } = $props();
	let closed = $state<string[]>([]);
	const docs = [
		{ id: 'readme', label: 'README.md' },
		{ id: 'notes', label: 'Notes' }
	];
</script>

{#if which === 'tabs'}
	<div id="tabs" style="padding: 24px">
		<Tabs tabs={docs.filter((d) => !closed.includes(d.id))} value="readme" label="Documents" closable onclose={(id) => closed.push(id)}>
			{#snippet actions()}<IconButton icon="plus" label="New document" />{/snippet}
		</Tabs>
		<output id="closed">{closed.join(',')}</output>
	</div>
{/if}
