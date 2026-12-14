<script module>
	export const meta = {
		title: 'Text actions, disabled, danger, links and per-row targets',
		caption: 'an action without icon is a text button; disabled and danger carry into More; href renders a link; the same id on different targets is allowed.',
		layout: 'stack',
		resizable: true
	};
</script>

<script lang="ts">
	import { ActionBar, Text, type PageAction } from '@dorsk/tsumikit';
	import { tracks } from '../../fixtures';

	const secondary: PageAction[] = [
		{ id: 'monitor', label: 'Unmonitored' },
		{ id: 'download', label: 'Download', icon: 'download', disabled: true },
		{ id: 'open', label: 'Open in browser', icon: 'external', href: '#action-bar' },
		{ id: 'delete', label: 'Delete', icon: 'trash', danger: true }
	];
</script>

<ActionBar label="Album actions" primary={{ id: 'play', label: 'Play album', icon: 'play' }} {secondary} />
{#each tracks.slice(0, 3) as track (track.id)}
	<div class="row">
		<Text>{track.title}</Text>
		<ActionBar
			label="{track.title} actions"
			secondary={[
				{ id: 'play', target: String(track.id), label: `Play ${track.title}`, icon: 'play' },
				{ id: 'queue', target: String(track.id), label: `Queue ${track.title}`, icon: 'list' }
			]}
		/>
	</div>
{/each}

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 7rem;
		align-items: center;
		gap: var(--sp-2);
	}
</style>
