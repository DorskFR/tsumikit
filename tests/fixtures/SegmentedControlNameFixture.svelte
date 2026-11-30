<script lang="ts">
	import SegmentedControl, {
		type SegmentOption
	} from '../../src/lib/components/molecules/SegmentedControl.svelte';

	let { collapse = 'never', link = false }: { collapse?: 'never' | 'mobile'; link?: boolean } =
		$props();

	const filters: SegmentOption[] = [
		{ value: 'all', label: 'All', count: 742 },
		{ value: 'missing', label: 'Missing', count: 120 },
		{ value: 'plain', label: 'Plain' }
	];
	const views: SegmentOption[] = [
		{ value: 'grid', icon: 'grid', ariaLabel: 'Grid view' },
		{ value: 'list-view', icon: 'list' }
	];
</script>

<div id="filters">
	<SegmentedControl
		options={filters}
		label="Filter"
		collapseLabels={collapse}
		href={link ? (v) => `#${v}` : undefined}
	/>
</div>
<div id="views">
	<SegmentedControl variant="icon" options={views} label="View" href={link ? (v) => `#${v}` : undefined} />
</div>
