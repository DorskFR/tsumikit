<script module>
	export const meta = {
		title: 'Title once, with an app bar',
		caption: 'bind:titleVisible: the app bar shows the title only after the h1 has scrolled away, so it is never on screen twice.',
		layout: 'frame',
		height: '22rem'
	};
</script>

<script lang="ts">
	import { DetailHeader, PageShell, SectionHeader, Text } from '@dorsk/tsumikit';
	import { tracks } from '../../fixtures';

	let titleVisible = $state(true);
</script>

<div class="page">
	<div class="bar">
		<Text weight="semibold">{titleVisible ? '' : 'Neon Rain'}</Text>
	</div>
	<PageShell>
		<DetailHeader
			title="Neon Rain"
			eyebrow="Album"
			subtitle="Kaleido"
			artwork={{ src: null, alt: '', seed: 'Neon Rain' }}
			primary={{ id: 'play', label: 'Play', icon: 'play' }}
			bind:titleVisible
		/>
		<section>
			<SectionHeader title="Tracks" />
			{#each tracks as track (track.id)}<Text as="p">{track.title}</Text>{/each}
		</section>
	</PageShell>
</div>

<style>
	.page {
		height: 100%;
		overflow-y: auto;
		scroll-padding-top: var(--control-height-default);
	}
	.bar {
		position: sticky;
		top: 0;
		z-index: 1;
		min-height: var(--control-height-default);
		display: flex;
		align-items: center;
		padding-inline: var(--sp-4);
		background: var(--bg);
	}
</style>
