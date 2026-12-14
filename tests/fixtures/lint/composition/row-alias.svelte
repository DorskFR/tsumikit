<script>
	import { DetailHeader } from '@dorsk/tsumikit';
	const Hdr = DetailHeader;
	let { tracks, play } = $props();
</script>

<Hdr title="Album" />
<button type="button" onclick={play}>Play all</button>
