<script>
	import { Button, DetailHeader, Link } from '@dorsk/tsumikit';
	let { share } = $props();
</script>

<DetailHeader title="Album">
	{#snippet subtitle()}
		<Button onclick={share}>Share</Button>
	{/snippet}
</DetailHeader>
