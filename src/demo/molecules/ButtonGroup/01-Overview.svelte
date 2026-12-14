<script module>
	export const meta = {
		title: 'Draft row actions',
		caption: 'Launch (primary), Edit (default) and Discard (danger) as one joined group at the end of each row; size="sm", label names the group.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { ButtonGroup, Button, Icon, Text, toasts } from '@dorsk/tsumikit';

	let drafts = $state([
		{ id: 'd1', title: 'Rotate the staging TLS certificates', edited: '2 min ago' },
		{ id: 'd2', title: 'Backfill invoices for the October billing run', edited: '1 h ago' },
		{ id: 'd3', title: 'Bump the worker image and redeploy', edited: 'yesterday' }
	]);
	let launching = $state<string | null>(null);

	async function launch(id: string) {
		launching = id;
		await new Promise((r) => setTimeout(r, 800));
		launching = null;
		drafts = drafts.filter((d) => d.id !== id);
		toasts.ok('Session launched');
	}
</script>

<ul class="rows">
	{#each drafts as draft (draft.id)}
		<li class="row">
			<span class="title">
				<Text truncate>{draft.title}</Text>
				<Text size="xs" tone="muted">edited {draft.edited}</Text>
			</span>
			<ButtonGroup label="Draft actions" size="sm">
				<Button variant="primary" loading={launching === draft.id} onclick={() => launch(draft.id)}>
					<Icon name="play" /><span data-label>Launch</span>
				</Button>
				<Button disabled={launching === draft.id} onclick={() => toasts.show(`Editing "${draft.title}"`)}>
					<Icon name="edit" /><span data-label>Edit</span>
				</Button>
				<Button
					variant="danger"
					disabled={launching === draft.id}
					onclick={() => (drafts = drafts.filter((d) => d.id !== draft.id))}
				>
					<Icon name="trash" /><span data-label>Discard</span>
				</Button>
			</ButtonGroup>
		</li>
	{:else}
		<li class="row"><Text tone="muted">No drafts left.</Text></li>
	{/each}
</ul>

<style>
	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		padding: var(--sp-2) var(--sp-3);
		border: var(--edge-width) solid var(--border);
		border-radius: var(--r-md);
	}
	.title {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		min-width: 0;
	}
</style>
