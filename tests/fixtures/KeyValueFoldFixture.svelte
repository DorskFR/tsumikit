<script lang="ts">
	import KeyValue from '../../src/lib/components/molecules/KeyValue.svelte';

	const rows = [
		{ label: 'Region', value: 'eu-west-1' },
		{ label: 'Status', value: 'healthy' },
		{ label: 'Memory', value: '15.4 GB' },
		{ label: 'Uptime', value: '120 days' }
	];
</script>

<div id="narrow" style="width: 300px; font-size: 200%"><KeyValue columns={2} {rows} /></div>
<div id="wide" style="width: 640px"><KeyValue columns={2} {rows} /></div>
