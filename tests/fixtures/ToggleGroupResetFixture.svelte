<script lang="ts">
	import Popover from '../../src/lib/components/molecules/Popover.svelte';
	import ToggleGroup from '../../src/lib/components/molecules/ToggleGroup.svelte';

	const items = [
		{ value: 'merge', label: 'Label for merge', tone: 'ok' as const },
		{ value: 'hold', label: 'Hold', tone: 'warn' as const }
	];
	let value = $state<string[]>(['merge']);
</script>

<div class="app">
	<div class="row" id="flex">
		<button type="button" class="raw" aria-pressed="false">Raw</button>
		<ToggleGroup label="Quick actions" {items} bind:value />
	</div>
	<div class="grid" id="grid">
		<ToggleGroup label="Quick actions" {items} bind:value size="md" />
	</div>
	<div class="row" id="pop">
		<Popover label="Labels" open>
			{#snippet trigger()}L{/snippet}
			<div class="row" id="panel"><ToggleGroup label="Quick actions" {items} bind:value /></div>
		</Popover>
	</div>
</div>
