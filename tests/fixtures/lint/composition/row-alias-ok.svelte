<script>
	import { DetailHeader } from '@dorsk/tsumikit';
	const Hdr = DetailHeader;
	let { tracks, play } = $props();
</script>

<Hdr title="Album" />
{#each tracks as t}<button type="button" onclick={() => play(t)}>Play</button>{/each}
