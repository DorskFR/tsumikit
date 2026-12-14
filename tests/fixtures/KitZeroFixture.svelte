<script lang="ts">
	import Badge from '../../src/lib/components/atoms/Badge.svelte';
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import Input from '../../src/lib/components/atoms/Input.svelte';
	import Textarea from '../../src/lib/components/atoms/Textarea.svelte';
	import MasterDetail from '../../src/lib/components/layouts/MasterDetail.svelte';
	import PageShell from '../../src/lib/components/layouts/PageShell.svelte';
	import Toolbar from '../../src/lib/components/layouts/Toolbar.svelte';
	import EmptyState from '../../src/lib/components/molecules/EmptyState.svelte';
	import FilterInput from '../../src/lib/components/molecules/FilterInput.svelte';
	import InputGroup from '../../src/lib/components/molecules/InputGroup.svelte';
	import DataTable, { type Column } from '../../src/lib/components/organisms/DataTable.svelte';
	import type { Schema } from '../../src/lib/query/schema';

	let { which }: { which: string } = $props();
	let query = $state('status:open');
	const schema: Schema = { fields: [{ name: 'status', label: 'Status', type: 'string' }] };
	type Row = { id: number; name: string; size: string };
	const columns: Column<Row>[] = [
		{ key: 'name', label: 'Name', role: 'title' },
		{ key: 'size', label: 'Size', role: 'meta' }
	];
	const rows: Row[] = [
		{ id: 1, name: 'alpha.tar.gz', size: '12 MB' },
		{ id: 2, name: 'beta.tar.gz', size: '3 MB' }
	];
</script>

{#if which === 'badge'}
	<div id="badge" style="display: flex; gap: 12px; padding: 24px">
		<Badge truncate maxWidth="16ch" tone="info" removable onremove={() => {}}>feature/very-long-branch-name-that-clips</Badge>
	</div>
{:else if which === 'filter'}
	<div id="filter" style="padding: 24px"><FilterInput {schema} bind:value={query} placeholder="Filter" /></div>
	<div id="filter-sm" style="padding: 24px"><FilterInput {schema} bind:value={query} size="sm" placeholder="Filter" /></div>
{:else if which === 'group'}
	<div id="group" style="padding: 24px">
		<InputGroup>
			<Input placeholder="Message" />
			{#snippet trailing()}<Button variant="primary" size="sm">Send</Button>{/snippet}
		</InputGroup>
	</div>
{:else if which === 'focus'}
	<div style="padding: 24px"><Input id="field" placeholder="Name" /><Textarea id="area" placeholder="Notes" /></div>
{:else if which === 'master'}
	<div id="master" style="height: 300px">
		<MasterDetail selected={false}>
			{#snippet list()}<p id="list-text">List</p>{/snippet}
			{#snippet detail()}<p>Detail</p>{/snippet}
			{#snippet empty()}<p id="empty-text">Pick an item</p>{/snippet}
		</MasterDetail>
	</div>
{:else if which === 'toolbar'}
	<Toolbar label="Files" collapseBelow="34rem" items={[{ label: 'Archive', onselect: () => {} }]}>
		<Button id="keep">New</Button>
		<span data-overflow id="hide"><Button>Archive</Button></span>
	</Toolbar>
{:else if which === 'table'}
	<DataTable {columns} {rows} rowKey={(r) => r.id} responsive="stack" />
{:else if which === 'empty'}
	<PageShell>
		<EmptyState title="Nothing here yet" description="Add a file to get started." />
	</PageShell>
{/if}
