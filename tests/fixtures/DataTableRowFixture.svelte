<script lang="ts">
	import DataTable, { type Column } from '../../src/lib/components/organisms/DataTable.svelte';

	type Row = { id: number; name: string; [key: string]: unknown };

	let {
		log,
		columns = [
			{ key: 'pick', label: 'Pick' },
			{ key: 'name', label: 'Name', sortable: true }
		],
		rows = [{ id: 1, name: 'a' }],
		clickable = true
	}: { log: string[]; columns?: Column<Row>[]; rows?: Row[]; clickable?: boolean } = $props();
</script>

<DataTable
	{columns}
	{rows}
	rowKey={(r) => r.id}
	onrowclick={clickable ? (r) => log.push(rows.length > 1 ? `row:${r.name}` : 'row') : undefined}
	cellSnippets={{ pick }}
>
	{#snippet rowActions()}
		<button type="button" data-testid="act" onclick={() => log.push('action')}>Del<span>!</span></button>
	{/snippet}
</DataTable>

{#snippet pick()}
	<label data-testid="pick-label"><input type="checkbox" data-testid="pick" onchange={() => log.push('pick')} /> pick</label>
{/snippet}
