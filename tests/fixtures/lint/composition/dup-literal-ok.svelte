<script>
	import { DetailHeader } from '@dorsk/tsumikit';
	let { play } = $props();
</script>

<DetailHeader
	title="Album"
	secondary={[
		{ id: 'play', target: 'track-1', label: 'Play', onselect: play },
		{ id: 'queue', label: 'Queue' },
		{ id: 'play', target: 'track-2', label: 'Play', onselect: play }
	]}
/>
