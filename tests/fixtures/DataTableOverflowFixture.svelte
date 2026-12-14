<script lang="ts">
	import DataTable, { type Column } from '../../src/lib/components/organisms/DataTable.svelte';

	type Row = { id: number; name: string; region: string; role: string; owner: string; note: string };

	let { responsive = 'scroll' }: { responsive?: 'scroll' | 'stack' } = $props();

	const columns: Column<Row>[] = [
		{ key: 'name', label: 'Service', nowrap: true },
		{ key: 'region', label: 'Region', nowrap: true },
		{ key: 'role', label: 'Role', nowrap: true },
		{ key: 'owner', label: 'Owner', nowrap: true },
		{ key: 'note', label: 'Note', nowrap: true }
	];
	const rows: Row[] = [1, 2, 3].map((id) => ({
		id,
		name: `postgres-primary-${id}`,
		region: 'ap-northeast-1',
		role: 'database',
		owner: 'platform-infrastructure',
		note: 'failover rehearsal scheduled'
	}));
</script>

<DataTable {columns} {rows} rowKey={(r) => r.id} {responsive} />
