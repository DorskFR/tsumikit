<script module>
	export const meta = {
		title: 'Wide table on a phone',
		caption: 'The default responsive="scroll" keeps every column and scrolls inside the table, never the page; a shadow marks the side with hidden columns (data-overflow="start|end|both").',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { DataTable, type Column } from '@dorsk/tsumikit';
	import { memory, services, type Service } from './data';

	const columns: Column<Service>[] = [
		{ key: 'name', label: 'Service', nowrap: true },
		{ key: 'role', label: 'Role' },
		{ key: 'region', label: 'Region', nowrap: true },
		{ key: 'status', label: 'Status' },
		{ key: 'cpu', label: 'CPU', align: 'right', get: (s) => `${s.cpu}%` },
		{ key: 'memoryMb', label: 'Memory', align: 'right', nowrap: true, get: memory },
		{ key: 'uptimeDays', label: 'Uptime', align: 'right', nowrap: true, get: (s) => `${s.uptimeDays} d` }
	];
</script>

<DataTable {columns} rows={services} rowKey={(s) => s.id} />
