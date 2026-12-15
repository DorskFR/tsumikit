<script lang="ts">
	import { Icon, Menu } from '@dorsk/tsumikit';

	const items = [
		{ label: 'Rename', icon: 'edit' as const, onselect: () => {} },
		{ label: 'Duplicate', onselect: () => {} },
		{ label: 'Delete', danger: true, onselect: () => {} }
	];
</script>

<main>
	<Menu label="Playlist actions" open {items} box="sm">
		{#snippet trigger()}<Icon name="more" />{/snippet}
	</Menu>
</main>
