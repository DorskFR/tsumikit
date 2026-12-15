<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import Icon from '../../src/lib/components/atoms/Icon.svelte';
	import Input from '../../src/lib/components/atoms/Input.svelte';
	import Cluster from '../../src/lib/components/layouts/Cluster.svelte';
	import Menu from '../../src/lib/components/molecules/Menu.svelte';
	import Select from '../../src/lib/components/atoms/Select.svelte';
	import SegmentedControl from '../../src/lib/components/molecules/SegmentedControl.svelte';

	const items = [{ label: 'Rename', onselect: () => {} }];
</script>

<div style="padding: 24px; display: grid; gap: 48px; justify-items: start">
	<div id="row">
		<Cluster align="center" size="sm">
			<Input size="sm" placeholder="Filter services" aria-label="Filter services" width="12rem" />
			<SegmentedControl control options={[{ value: 'running', label: 'Running' }, { value: 'stopped', label: 'Stopped' }]} value="running" label="Status" />
			<Button control>Refresh</Button>
		</Cluster>
	</div>
	<div id="select" style="width: 12rem">
		<Select size="sm" aria-label="Sort" options={[{ value: 'name', label: 'Name' }]} value="name" />
	</div>
	<div id="alone">
		<Menu label="Alone" {items} box="sm">{#snippet trigger()}<Icon name="more" />{/snippet}</Menu>
	</div>
	<div id="tight" style="display: flex; gap: var(--sp-1)">
		<Button size="sm">Before</Button>
		<Menu label="Between" {items} box="sm">{#snippet trigger()}<Icon name="more" />{/snippet}</Menu>
		<Button size="sm">After</Button>
	</div>
	<div id="cell" style="display: flex; gap: var(--sp-1)">
		<Button size="sm">Main</Button>
		<span><Menu label="Cell" {items} size="sm" block>{#snippet trigger()}<Icon name="more" />{/snippet}</Menu></span>
	</div>
	<div id="lead" style="display: flex; gap: var(--sp-1)">
		<Menu label="Leading" {items} box="sm">{#snippet trigger()}<Icon name="more" />{/snippet}</Menu>
		<Button size="sm">After</Button>
	</div>
</div>
