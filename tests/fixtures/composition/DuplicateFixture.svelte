<script lang="ts">
	import ActionBar from '../../../src/lib/components/organisms/ActionBar.svelte';

	let { same = true }: { same?: boolean } = $props();
</script>

<ActionBar
	label="Track actions"
	secondary={[
		{ id: 'play', target: 'track-1', label: 'Play', icon: 'play' },
		{ id: 'play', target: same ? 'track-1' : 'track-2', label: 'Play', icon: 'play' }
	]}
/>
