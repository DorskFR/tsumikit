<script module>
	export const meta = {
		title: 'Quick actions on a pull request',
		caption: 'Each option toggles on its own with aria-pressed and its own tone; bind:value holds the pressed values in items order.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Text, ToggleGroup, type ToggleGroupItem } from '@dorsk/tsumikit';

	const items: ToggleGroupItem[] = [
		{ value: 'merge', label: 'Ready to merge', icon: 'git-merge', tone: 'ok' },
		{ value: 'hold', label: 'Hold', icon: 'pause', tone: 'warn' }
	];
	let value = $state<string[]>(['merge']);
	const filters: ToggleGroupItem[] = [
		{ value: 'mine', label: 'Mine' },
		{ value: 'review', label: 'Needs review', tone: 'info' },
		{ value: 'draft', label: 'Drafts', tone: 'neutral' },
		{ value: 'stale', label: 'Stale', tone: 'danger', disabled: true }
	];
	let shown = $state<string[]>(['review']);
</script>

<ToggleGroup label="Quick actions" {items} bind:value />
<Text size="xs" tone="muted">Pressed: {value.join(', ') || 'none'}</Text>
<ToggleGroup label="Filters" items={filters} bind:value={shown} equal={false} pill />
