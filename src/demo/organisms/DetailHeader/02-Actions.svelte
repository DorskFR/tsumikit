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
</script>

{#each [0, 1, 3, 8] as count (count)}
	<DetailHeader
		title="Low Tide"
		eyebrow="{count} secondary"
		meta={['June Hollow', '2025']}
		artwork={{ src: null, alt: '', seed: 'Low Tide' }}
		primary={play}
		secondary={pool.slice(0, count)}
	/>
{/each}
