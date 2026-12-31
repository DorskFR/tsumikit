<script lang="ts">
	import ResizablePanel from '#lib/components/layouts/ResizablePanel.svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import IconButton from '#lib/components/molecules/IconButton.svelte';
	import Menu from '#lib/components/molecules/Menu.svelte';
	import Popover from '#lib/components/molecules/Popover.svelte';

	let { scrim = false }: { scrim?: boolean } = $props();
	let open = $state(true);
	let closes = $state(0);
	const items = [{ label: 'Rename', onselect: () => {} }, { label: 'Archive', onselect: () => {} }];
</script>

<ResizablePanel mode="overlay" label="Drawer" bind:open onclose={() => closes++} {scrim}>
	{#snippet panel()}
		<div style="display: flex; flex-direction: column; align-items: flex-start; gap: 48px; padding: 48px">
			<span id="state" data-open={open} data-closes={closes}></span>
			<IconButton id="icon" label="Back" icon="chevron-left" box="sm" />
			<Menu id="ghost" label="More" {items} variant="ghost" box="sm">
				{#snippet trigger()}<Icon name="more" />{/snippet}
			</Menu>
			<Menu id="small" label="Small" {items} size="sm" variant="ghost">
				{#snippet trigger()}<Icon name="more" />{/snippet}
			</Menu>
			<Popover id="pop" label="Info">
				{#snippet trigger()}<Icon name="info" />{/snippet}
				<p>details</p>
			</Popover>
		</div>
	{/snippet}
</ResizablePanel>
