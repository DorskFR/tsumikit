<script lang="ts">
	import { Button, Cluster, Container, Heading, IconButton, Stack, Text } from '@dorsk/tsumikit';

	let { title, year, tracks }: { title: string; year: number; tracks: string[] } = $props();
</script>

<header class="top"><Text weight="semibold">Library</Text></header>
<Container as="main">
	<Stack gap="var(--sp-3)">
		<Heading level={1}>{title}</Heading>
		<Text tone="muted">{year} · {tracks.length} songs</Text>
		<Cluster>
			<Button variant="primary">Play album</Button>
			<Button>Shuffle</Button>
			<IconButton icon="list" label="Queue" />
			<IconButton icon="share" label="Share" />
			<IconButton icon="more" label="More" />
		</Cluster>
		<ul class="tracks">
			{#each tracks as track (track)}
				<li><Text>{track}</Text><IconButton icon="more" label="Actions for {track}" /></li>
			{/each}
		</ul>
	</Stack>
</Container>

<style>
	.top {
		display: flex;
		padding: var(--sp-3) var(--sp-4);
	}
	.tracks {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tracks li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--sp-2) 0;
	}
</style>
