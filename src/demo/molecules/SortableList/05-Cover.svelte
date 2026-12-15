<script module>
	export const meta = {
		title: 'Music queue: the cover is the handle',
		caption: 'A cover snippet makes the artwork the row\'s one control: drag it, or focus it and press Space to move the track with the arrow keys. The title stays plain text and the ↑/↓ buttons are off. The playing track is locked.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Artwork, SortableList, Text, formatMediaTime } from '@dorsk/tsumikit';
	import { tracks } from '../../fixtures';

	let queue = $state(tracks.slice(0, 5));
	const playing = tracks[0].id;
</script>

<SortableList
	items={queue}
	key={(t) => String(t.id)}
	name={(t) => t.title}
	label="Up next"
	locked={(t) => t.id === playing}
	canMove={(_key, to) => to > 0}
	onreorder={(keys) => (queue = keys.map((k) => queue.find((t) => String(t.id) === k)!))}
>
	{#snippet cover(t)}<Artwork alt="" seed={t.album} fallback="icon" icon="audio-lines" />{/snippet}
	{#snippet row(t)}
		<span class="track">
			<Text weight={t.id === playing ? 'semibold' : undefined} tone={t.id === playing ? 'accent' : undefined} truncate>{t.title}</Text>
			<Text size="xs" tone="muted" truncate>{t.artist}</Text>
		</span>
		<Text size="xs" tone="muted" numeric>{formatMediaTime(t.durationS)}</Text>
	{/snippet}
</SortableList>

<style>
	.track {
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
</style>
