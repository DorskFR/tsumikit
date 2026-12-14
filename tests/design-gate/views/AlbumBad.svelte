<script lang="ts">
	import { Button, Cluster, Container, Heading, IconButton, Stack, Text } from '@dorsk/tsumikit';

	let { title, year, tracks }: { title: string; year: number; tracks: string[] } = $props();
</script>

<header class="top"><Text weight="semibold">{title}</Text></header>
<Container as="main">
	<Stack gap="var(--sp-3)">
		<Heading level={1}>{title}</Heading>
		<Text tone="muted">{year} · {tracks.length} songs</Text>
		<Cluster>
			<Button size="sm">Unmonitored</Button>
			<IconButton icon="more" label="More" box="lg" />
		</Cluster>
		<Cluster>
			<IconButton icon="list" label="Queue" />
			<IconButton icon="share" label="Share" />
		</Cluster>
		<Cluster>
			<IconButton icon="download" label="Download" />
		</Cluster>
		<ul class="tracks">
			{#each tracks as track (track)}
				<li class="nowrap"><Text>{track}</Text></li>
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
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.nowrap {
		width: 12rem;
		overflow: hidden;
		white-space: nowrap;
	}
</style>
