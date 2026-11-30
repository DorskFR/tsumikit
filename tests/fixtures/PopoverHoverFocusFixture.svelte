<script lang="ts">
	import Popover from '../../src/lib/components/molecules/Popover.svelte';

	let {
		variant,
		openOn = 'hover',
		sound = true,
		pressed = false
	}: { variant?: 'toggle'; openOn?: 'click' | 'hover'; sound?: boolean; pressed?: boolean } = $props();
</script>

<Popover label="Search" id="pop" {variant} {openOn} {sound} {pressed} hoverDelay={0}>
	{#snippet trigger()}Search{/snippet}
	{#snippet children()}<input id="field" aria-label="Query" />{/snippet}
</Popover>
