<script lang="ts">
	import Badge from '$lib/components/atoms/Badge.svelte';

	let { log }: { log: string[] } = $props();
</script>

<Badge id="link" href="#tag-x" removable onremove={() => log.push('remove-link')}>tag x</Badge>
<Badge
	id="btn"
	as="button"
	tone="info"
	removable
	onclick={() => log.push('main-btn')}
	onremove={() => log.push('remove-btn')}>toggle</Badge
>
<Badge
	id="ext"
	href="#ext"
	external
	color="tomato"
	actionIcon="retry"
	actionLabel="Retry"
	onaction={() => log.push('action-ext')}>ext</Badge
>
<Badge id="static" removable onremove={() => log.push('remove-static')}>static</Badge>
<Badge id="plain-link" href="#plain">plain</Badge>
