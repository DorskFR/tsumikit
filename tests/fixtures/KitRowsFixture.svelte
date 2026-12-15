<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import IconButton from '../../src/lib/components/molecules/IconButton.svelte';
	import Switch from '../../src/lib/components/atoms/Switch.svelte';
	import Stack from '../../src/lib/components/layouts/Stack.svelte';
	import Toolbar from '../../src/lib/components/layouts/Toolbar.svelte';
	import FontScalePicker from '../../src/lib/components/molecules/FontScalePicker.svelte';
	import SegmentedControl from '../../src/lib/components/molecules/SegmentedControl.svelte';

	let { which }: { which: string } = $props();
	const items = [{ label: 'Archive', onselect: () => {} }];
	const options = [
		{ value: 'a', label: 'One' },
		{ value: 'b', label: 'Two' }
	];
</script>

{#if which === 'toolbar'}
	<div id="compact">
		<Toolbar label="Compact" density="compact" collapseBelow="200rem" {items}>
			<SegmentedControl control size="sm" {options} value="a" label="Pick" />
			<Button control>Go</Button>
			<span data-overflow><Button>Archive</Button></span>
		</Toolbar>
	</div>
	<div id="default">
		<Toolbar label="Default" collapseBelow="200rem" {items}>
			<IconButton icon="edit" label="Edit" />
			<span data-overflow><Button>Archive</Button></span>
		</Toolbar>
	</div>
{:else if which === 'font'}
	<FontScalePicker />
{:else if which === 'switches'}
	<Stack gap="var(--sp-2)">
		<Switch label="Weekly digest" labelVisible checked />
		<Switch label="Beta features" labelVisible />
	</Stack>
{/if}
