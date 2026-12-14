<script module>
	export const meta = {
		title: 'Inside an app that zeroes button padding',
		caption: 'The host below resets its buttons to padding 0 with a two-class selector; the chips keep their inline padding, beside and inside a popover panel.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Popover, Stack, Text, ToggleGroup, type ToggleGroupItem } from '@dorsk/tsumikit';

	const items: ToggleGroupItem[] = [
		{ value: 'merge', label: 'Ready to merge', tone: 'ok' },
		{ value: 'hold', label: 'Hold', tone: 'warn' }
	];
	let value = $state<string[]>([]);
</script>

<div class="host">
	<ToggleGroup label="Quick actions" {items} bind:value />
	<Popover label="Labels" variant="default" size="sm">
		{#snippet trigger()}Labels{/snippet}
		<Stack gap="var(--sp-2)" style="padding: var(--sp-2); min-width: 16rem">
			<Text size="xs" tone="muted">Quick actions</Text>
			<ToggleGroup label="Quick actions" {items} bind:value />
		</Stack>
	</Popover>
</div>

<style>
	.host {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--sp-3);
	}
	.host :global(button) {
		padding: 0;
		text-align: inherit;
	}
</style>
