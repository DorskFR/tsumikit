<script lang="ts">
	import Breadcrumb from '../../src/lib/components/molecules/Breadcrumb.svelte';
	import SegmentedControl from '../../src/lib/components/molecules/SegmentedControl.svelte';
	import Toggle from '../../src/lib/components/molecules/Toggle.svelte';

	const long = 'Mentions a deploy to the production cluster in the last seven days of the release train';
	let seg = $state('a');
</script>

<div id="toggle" style="display: flex; flex-wrap: wrap; width: 12rem">
	<Toggle pressed>{long}</Toggle>
</div>
<div id="seg" style="width: 16rem">
	<SegmentedControl
		label="Scope"
		block
		bind:value={seg}
		options={[
			{ value: 'a', label: long },
			{ value: 'b', label: 'All' }
		]}
	/>
</div>
<div id="crumbs" style="width: 16rem">
	<Breadcrumb items={[{ label: long, href: '#a' }, { label: 'Current' }]} />
</div>
