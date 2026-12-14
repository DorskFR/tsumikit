<script lang="ts">
	import { Button, DetailHeader, PageShell } from '@dorsk/tsumikit';
	let { tracks, play, extra, gutter } = $props();
</script>

<PageShell>
	<DetailHeader title="Album" secondary={tracks.map((t: { title: string }) => ({ id: 'play', target: 'album', label: t.title }))} />
	{#each tracks as t}<Button onclick={() => play(t)}>Play</Button>{/each}
	<DetailHeader title="Album" secondary={[{ id: 'play', label: 'play' }, ...extra]} />
	<section class={gutter} style="padding-inline: {gutter}"><h2>Tracks</h2></section>
</PageShell>
