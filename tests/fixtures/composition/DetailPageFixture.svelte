<script lang="ts">
	import Container from '../../../src/lib/components/layouts/Container.svelte';
	import PageShell from '../../../src/lib/components/layouts/PageShell.svelte';
	import SectionHeader from '../../../src/lib/components/molecules/SectionHeader.svelte';
	import DetailHeader from '../../../src/lib/components/organisms/DetailHeader.svelte';
	import { CASES, TRACKS, actions, primary } from './cases.js';

	let {
		name = 'short-3',
		log = [],
		inset = 'none',
		assumeWidth
	}: { name?: string; log?: string[]; inset?: 'none' | 'container' | 'raw'; assumeWidth?: number } = $props();

	const c = $derived(CASES.find((x) => x.name === name) ?? CASES[0]);
</script>

<PageShell>
	<DetailHeader
		title={c.title}
		eyebrow="Album"
		subtitle="Howard Shore"
		meta={['1993', `${TRACKS.length} songs`, '41 min']}
		artwork={c.artwork ? { src: null, alt: '', seed: c.title } : undefined}
		primary={primary(log)}
		secondary={actions(c.secondary, log)}
		{assumeWidth}
	/>
	<section data-fixture="tracks" style:padding-inline={inset === 'raw' ? '16px' : undefined}>
		{#if inset === 'container'}
			<Container gutter="1.5rem">
				<SectionHeader title="Tracks" />
				<ol class="tracks">{#each TRACKS as track (track)}<li>{track}</li>{/each}</ol>
			</Container>
		{:else}
			<SectionHeader title="Tracks" />
			<ol class="tracks">{#each TRACKS as track (track)}<li>{track}</li>{/each}</ol>
		{/if}
	</section>
</PageShell>

<style>
	.tracks {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
