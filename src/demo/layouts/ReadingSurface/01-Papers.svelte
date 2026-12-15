<script module>
	export const meta = {
		title: 'Three papers',
		caption: 'paper="light" | "sepia" | "dark": body text, muted text and links each keep 4.5:1 on their paper, whatever the app theme.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { AutoGrid, Heading, Link, ReadingSurface, Stack, Text } from '@dorsk/tsumikit';

	const papers = ['light', 'sepia', 'dark'] as const;
</script>

<AutoGrid min="14rem">
	{#each papers as paper (paper)}
		<ReadingSurface {paper} as="article">
			<Stack>
				<Heading level={3} size="md">Chapter 3: The Lighthouse</Heading>
				<Text as="p">
					The keeper climbed the hundred steps at dusk, as he had every evening for thirty years, and
					trimmed the wick by the last of the daylight.
				</Text>
				<Text as="p" size="sm" tone="muted">Page 41 of 312 · 12 min left in chapter</Text>
				<Text as="p" size="sm"><Link href="#notes">Read the translator's note</Link></Text>
			</Stack>
		</ReadingSurface>
	{/each}
</AutoGrid>
