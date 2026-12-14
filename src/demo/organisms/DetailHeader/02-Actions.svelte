<script module>
	export const meta = {
		title: 'Zero, one, three and eight secondaries',
		caption: 'secondary in priority order; maxInline (default 4) caps how many sit inline however wide the row is.',
		layout: 'stack',
		resizable: true
	};
</script>

<script lang="ts">
	import { DetailHeader, type PageAction } from '@dorsk/tsumikit';

	const pool: PageAction[] = [
		{ id: 'like', label: 'Like', icon: 'heart' },
		{ id: 'queue', label: 'Add to queue', icon: 'list' },
		{ id: 'download', label: 'Download', icon: 'download' },
		{ id: 'share', label: 'Share', icon: 'share' },
		{ id: 'monitor', label: 'Unmonitored' },
		{ id: 'open', label: 'Open in browser', icon: 'external', href: '#detail-header' },
		{ id: 'edit', label: 'Edit metadata', icon: 'edit' },
		{ id: 'delete', label: 'Delete', icon: 'trash', danger: true }
	];
	const play: PageAction = { id: 'play', label: 'Play', icon: 'play' };
	const albums = [
		{ count: 0, title: 'Low Tide', artist: 'June Hollow' },
		{ count: 1, title: 'Neon Rain', artist: 'Kaleido' },
		{ count: 3, title: 'Lantern', artist: 'Paper Moons' },
		{ count: 8, title: 'Glass Harbour', artist: 'The Quiet Hours' }
	];
</script>

{#each albums as { count, title, artist } (count)}
	<DetailHeader
		{title}
		eyebrow="{count} secondary"
		meta={[artist, '2025']}
		artwork={{ src: null, alt: '', seed: title }}
		primary={play}
		secondary={pool.slice(0, count)}
	/>
{/each}
