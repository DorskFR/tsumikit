<script module>
	export const meta = {
		title: 'Content that arrives after opening',
		caption: 'The panel re-places itself whenever its size changes, so data that loads after the open stays inside the viewport.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, Popover, Spinner, Text } from '@dorsk/tsumikit';
	import { services } from '../../fixtures';

	let loaded = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function load() {
		loaded = false;
		clearTimeout(timer);
		timer = setTimeout(() => (loaded = true), 600);
	}
	$effect(() => () => clearTimeout(timer));
</script>

<Cluster justify="end">
	<Popover label="Service owners" variant="default" size="sm" onopen={load}>
		{#snippet trigger()}Owners{/snippet}
		{#if loaded}
			<ul class="owners">
				{#each services as svc (svc.id)}
					<li><Text size="sm" weight="semibold">{svc.name}</Text><Text size="xs" tone="muted">{svc.region} · on-call rotation for platform reliability</Text></li>
				{/each}
			</ul>
		{:else}
			<div class="loading"><Spinner /><Text size="sm" tone="muted">Loading…</Text></div>
		{/if}
	</Popover>
</Cluster>

<style>
	.owners {
		display: grid;
		gap: var(--sp-2);
		margin: 0;
		padding: var(--sp-2) var(--sp-3);
		list-style: none;
	}
	.owners li {
		display: grid;
	}
	.loading {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) var(--sp-3);
	}
</style>
