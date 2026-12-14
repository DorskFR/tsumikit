<script module>
	export const meta = {
		title: 'Detail page',
		caption: 'PageShell owns the gutter and the section gap; header, track list and credits all start on the same edge.',
		layout: 'frame',
		height: '28rem',
		resizable: true
	};
</script>

<script lang="ts">
	import { DetailHeader, KeyValue, PageShell, SectionHeader, Text } from '@dorsk/tsumikit';
	import { tracks } from '../../fixtures';
</script>

<PageShell>
	<DetailHeader
		title="Neon Rain"
		eyebrow="Album"
		subtitle="Kaleido"
		meta={['2026', `${tracks.length} songs`]}
		artwork={{ src: null, alt: '', seed: 'Neon Rain' }}
		primary={{ id: 'play', label: 'Play', icon: 'play' }}
		secondary={[
			{ id: 'like', label: 'Like', icon: 'heart' },
			{ id: 'queue', label: 'Add to queue', icon: 'list' },
			{ id: 'share', label: 'Share', icon: 'share' }
		]}
	/>
	<section>
		<SectionHeader title="Tracks" count={tracks.length} />
		{#each tracks as track (track.id)}<Text as="p">{track.title}</Text>{/each}
	</section>
	<section>
		<SectionHeader title="Credits" />
		<KeyValue rows={[{ label: 'Label', value: 'Static Bloom Records' }, { label: 'Released', value: 'March 2026' }]} />
	</section>
</PageShell>
