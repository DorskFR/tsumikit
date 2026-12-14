<script module>
	export const meta = {
		title: 'Episode actions',
		caption: 'primary, secondary: icon actions sit inline as icon buttons, the tail moves into More as the row narrows.',
		layout: 'stack',
		resizable: true
	};
</script>

<script lang="ts">
	import { ActionBar, Text, type PageAction } from '@dorsk/tsumikit';

	let last = $state('nothing yet');
	const act = (label: string) => () => (last = label);
	const secondary: PageAction[] = [
		{ id: 'watched', label: 'Mark as watched', icon: 'check', onselect: act('Mark as watched') },
		{ id: 'search', label: 'Search for a release', icon: 'search', onselect: act('Search') },
		{ id: 'subtitles', label: 'Subtitles', icon: 'text-cursor', onselect: act('Subtitles') },
		{ id: 'open', label: 'Open on TVDB', icon: 'external', href: 'https://thetvdb.com' },
		{ id: 'delete', label: 'Delete files', icon: 'trash', danger: true, onselect: act('Delete files') }
	];
</script>

<ActionBar
	label="Episode actions"
	primary={{ id: 'play', label: 'Play episode', icon: 'play', onselect: act('Play episode') }}
	{secondary}
/>
<Text size="sm" tone="muted">Last action: {last}</Text>
