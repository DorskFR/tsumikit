<script lang="ts">
	import Menu, { type MenuItem } from '../../src/lib/components/molecules/Menu.svelte';

	const mixed: MenuItem[] = [
		{ label: 'Unread only', icon: 'bell', pressed: true },
		{ label: 'Started by anyone', pressed: true },
		{ label: 'Only mine', icon: 'user', pressed: false },
		{ label: 'Only scheduled', pressed: true, tag: 'new' },
		{ label: 'Reset', danger: true }
	];
	const plain: MenuItem[] = [
		{ label: 'Newest first', pressed: true },
		{ label: 'Oldest first', pressed: false }
	];
	let { iconless = false }: { iconless?: boolean } = $props();
</script>

<Menu label="Sections" open items={iconless ? plain : mixed}>
	{#snippet trigger()}⋯{/snippet}
</Menu>
