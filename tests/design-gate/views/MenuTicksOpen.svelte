<script lang="ts">
	import { Icon, Menu, type MenuItem } from '@dorsk/tsumikit';

	const items: MenuItem[] = [
		{ label: 'Unread only', icon: 'bell', pressed: true },
		{ label: 'Started by anyone', pressed: true },
		{ label: 'Only mine', icon: 'user', pressed: false },
		{ label: 'Only scheduled', pressed: false, tag: 'new' },
		{ label: 'Reset', danger: true }
	];
</script>

<main>
	<Menu label="Sections" open {items} box="sm">
		{#snippet trigger()}<Icon name="filter" />{/snippet}
	</Menu>
</main>
