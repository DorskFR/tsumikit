<script lang="ts">
	import { ActionBar, DetailHeader, PageShell, SectionHeader, Text, type PageAction } from '@dorsk/tsumikit';

	const songs = [
		'Dude Looks Like a Lady',
		'Overture',
		'Ballet of the Spoons',
		'Euphegenia',
		'The Bus Stop',
		'Finale'
	];
	let last = $state('');
	const act = (label: string) => () => (last = label);

	const secondary: PageAction[] = [
		{ id: 'shuffle', label: 'Shuffle', icon: 'retry', onselect: act('Shuffle') },
		{ id: 'monitor', label: 'Unmonitored', icon: 'eye-off', onselect: act('Unmonitored') },
		{ id: 'queue', label: 'Add to queue', icon: 'list', onselect: act('Add to queue') },
		{ id: 'share', label: 'Share', icon: 'share', onselect: act('Share') },
		{ id: 'download', label: 'Download', icon: 'download', onselect: act('Download') }
	];
</script>

<svelte:head>
	<title>Detail page composition · @dorsk/tsumikit</title>
</svelte:head>

<PageShell>
	<DetailHeader
		title="Mrs. Doubtfire"
		eyebrow="Album"
		subtitle="Howard Shore"
		meta={['1993', `${songs.length} songs`, '41 min']}
		artwork={{ src: null, alt: '', seed: 'Mrs. Doubtfire' }}
		primary={{ id: 'play', label: 'Play album', icon: 'play', onselect: act('Play album') }}
		{secondary}
	>
		{#if last}<Text size="sm" tone="muted">Last action: {last}</Text>{/if}
	</DetailHeader>
	<section>
		<SectionHeader title="Tracks" count={songs.length} />
		<ol class="tracks">
			{#each songs as song, i (song)}
				<li>
					<Text>{i + 1}. {song}</Text>
					<ActionBar
						label="{song} actions"
						secondary={[
							{ id: 'play', target: song, label: `Play ${song}`, icon: 'play', onselect: act(`Play ${song}`) },
							{ id: 'queue', target: song, label: `Queue ${song}`, icon: 'list', onselect: act(`Queue ${song}`) }
						]}
						maxInline={1}
					/>
				</li>
			{/each}
		</ol>
	</section>
</PageShell>

<style>
	.tracks {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tracks li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 6rem;
		align-items: center;
		gap: var(--sp-2);
		min-height: var(--control-height-default);
	}
</style>
