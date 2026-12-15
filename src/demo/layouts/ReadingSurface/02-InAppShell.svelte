<script module>
	export const meta = {
		title: 'Reader inside the app',
		caption: 'The header, sidebar and paper picker stay in the app theme; only the page takes the chosen paper.',
		layout: 'frame',
		height: '30rem'
	};
</script>

<script lang="ts">
	import {
		AppShell,
		Container,
		Heading,
		Link,
		NavItem,
		NavSection,
		type Paper,
		ReadingSurface,
		SegmentedControl,
		Stack,
		Text
	} from '@dorsk/tsumikit';

	let paper = $state<Paper>('sepia');
	const options = [
		{ value: 'light', label: 'Light' },
		{ value: 'sepia', label: 'Sepia' },
		{ value: 'dark', label: 'Dark' }
	];
</script>

<AppShell style="min-height: 100%; --z-header: 1">
	{#snippet header()}
		<Heading level={2} size="md">Shelf</Heading>
		<span style="flex: 1"></span>
		<SegmentedControl {options} bind:value={paper} label="Paper" />
	{/snippet}
	{#snippet sidebar()}
		<nav>
			<NavSection label="Contents">
				<NavItem label="1. Arrival" />
				<NavItem label="2. The Keeper" />
				<NavItem label="3. The Lighthouse" active />
			</NavSection>
		</nav>
	{/snippet}
	<Container size="40rem" pad>
		<ReadingSurface {paper} as="article">
			<Stack>
				<Heading level={3}>Chapter 3: The Lighthouse</Heading>
				<Text as="p">
					The keeper climbed the hundred steps at dusk, as he had every evening for thirty years, and
					trimmed the wick by the last of the daylight. Below him the tide turned over the rocks.
				</Text>
				<Text as="p">
					Nobody had asked him to keep the logbook, but he wrote in it anyway: the wind, the ships,
					the gulls that nested on the gallery rail.
				</Text>
				<Text as="p" size="sm" tone="muted">Page 41 of 312 · 12 min left in chapter</Text>
				<Text as="p" size="sm"><Link href="#notes">Read the translator's note</Link></Text>
			</Stack>
		</ReadingSurface>
	</Container>
</AppShell>
