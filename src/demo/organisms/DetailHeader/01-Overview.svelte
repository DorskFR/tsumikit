<script module>
	export const meta = {
		title: 'Album page',
		caption: 'title, eyebrow, subtitle, meta, artwork, primary, secondary: drag the handle to see secondaries move into More.',
		layout: 'stack',
		resizable: true
	};
</script>

<script lang="ts">
	import { DetailHeader, type PageAction } from '@dorsk/tsumikit';
	import { tracks } from '../../fixtures';

	const album = tracks[0];
	let last = $state('nothing yet');
	const act = (label: string) => () => (last = label);

	const secondary: PageAction[] = [
		{ id: 'like', label: 'Like', icon: 'heart', onselect: act('Like') },
		{ id: 'queue', label: 'Add to queue', icon: 'list', onselect: act('Add to queue') },
		{ id: 'download', label: 'Download', icon: 'download', onselect: act('Download') },
		{ id: 'share', label: 'Share', icon: 'share', onselect: act('Share') },
		{ id: 'edit', label: 'Edit metadata', icon: 'edit', onselect: act('Edit metadata') },
		{ id: 'delete', label: 'Delete', icon: 'trash', danger: true, onselect: act('Delete') }
	];
</script>

<DetailHeader
	title={album.album}
	eyebrow="Album"
	subtitle={album.artist}
	meta={['2026', '9 songs', '38 min']}
	artwork={{ src: null, alt: '', seed: album.album }}
	primary={{ id: 'play', label: 'Play', icon: 'play', onselect: act('Play') }}
	{secondary}
>
	<p>Last action: {last}</p>
</DetailHeader>
