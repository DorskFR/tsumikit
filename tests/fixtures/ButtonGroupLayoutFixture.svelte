<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import Icon from '../../src/lib/components/atoms/Icon.svelte';
	import ButtonGroup from '../../src/lib/components/molecules/ButtonGroup.svelte';
</script>

<div id="plain">
	<ButtonGroup label="Draft actions" size="sm">
		<Button variant="primary"><Icon name="play" /><span data-label>Launch</span></Button>
		<Button><Icon name="edit" /><span data-label>Edit</span></Button>
		<Button variant="danger"><Icon name="trash" /><span data-label>Discard</span></Button>
	</ButtonGroup>
</div>
<div id="row" style="display: flex; align-items: center; gap: 12px; width: 22rem">
	<span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
		Backfill invoices for the October billing run
	</span>
	<ButtonGroup label="Draft actions" size="sm">
		<Button variant="primary"><Icon name="play" /><span data-label>Launch</span></Button>
		<Button><Icon name="edit" /><span data-label>Edit</span></Button>
		<Button variant="danger"><Icon name="trash" /><span data-label>Discard</span></Button>
	</ButtonGroup>
</div>
<div id="narrow" style="width: 14rem">
	<ButtonGroup label="Release actions">
		<Button variant="primary">Publish to every region</Button>
		<Button>Schedule for later</Button>
		<Button variant="danger">Cancel</Button>
	</ButtonGroup>
</div>
<div id="cq" style="width: 20rem; container-type: inline-size">
	<ButtonGroup label="Draft actions" collapseLabels="container">
		<Button variant="primary"><Icon name="play" /><span data-label>Launch</span></Button>
		<Button><Icon name="edit" /><span data-label>Edit</span></Button>
		<Button variant="danger"><Icon name="trash" /><span data-label>Discard</span></Button>
	</ButtonGroup>
</div>
