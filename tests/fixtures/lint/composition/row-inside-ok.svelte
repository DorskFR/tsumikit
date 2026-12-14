<script>
	import { Button, DetailHeader, Link } from '@dorsk/tsumikit';
	let { share } = $props();
</script>

<DetailHeader title="Album">
	{#snippet subtitle()}
		<Link href="/artist">Artist</Link>
	{/snippet}
</DetailHeader>
