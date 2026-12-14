<script lang="ts">
	import FilterChips from '../../src/lib/components/molecules/FilterChips.svelte';

	const options = [
		{ id: 'all', label: 'All' },
		{ id: 'missing', label: 'Missing' },
		{ id: 'done', label: 'Done' }
	];
	let one = $state('all');
	let many = $state(['all']);
</script>

<div id="single"><FilterChips label="Status" {options} bind:value={one} collapse="never" /></div>
<div id="multiple"><FilterChips label="Status" {options} bind:value={many} multiple collapse="never" /></div>
