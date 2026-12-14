<script lang="ts">
	import FilterChips from '../../src/lib/components/molecules/FilterChips.svelte';
	import Menu from '../../src/lib/components/molecules/Menu.svelte';
	import Popover from '../../src/lib/components/molecules/Popover.svelte';
	import Tabs from '../../src/lib/components/molecules/Tabs.svelte';

	const LONG = 'Quarterly infrastructure reliability review for every production region and its on-call rotation';
	let chip = $state('long');
</script>

<div class="host">
	<div id="tabs">
		<Tabs tabs={[{ id: 'a', label: 'Overview' }, { id: 'long', label: LONG }]} value="long" label="Report tabs" />
	</div>
	<div id="chips">
		<FilterChips label="Status" collapse="never" options={[{ id: 'all', label: 'All' }, { id: 'long', label: LONG, count: 12 }]} bind:value={chip} />
	</div>
	<div id="trigger">
		<Popover label={LONG} variant="default" size="sm">
			{#snippet trigger()}{LONG}{/snippet}
			<p>Panel</p>
		</Popover>
	</div>
	<div id="menu">
		<Menu label="Actions" open items={[{ label: 'Open' }, { label: LONG }]} variant="default" size="sm">
			{#snippet trigger()}Actions{/snippet}
		</Menu>
	</div>
</div>

<style>
	.host {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
		padding: var(--sp-4);
	}
</style>
