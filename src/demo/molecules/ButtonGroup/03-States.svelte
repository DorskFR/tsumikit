<script module>
	export const meta = {
		title: 'States, collapse and overflow',
		caption: 'disabled and loading stay per segment; collapseLabels="container" drops [data-label] text inside a narrow query container; long labels wrap inside their segment instead of overflowing.',
		layout: 'stack',
		resizable: true
	};
</script>

<script lang="ts">
	import { ButtonGroup, Button, Icon, Text } from '@dorsk/tsumikit';
</script>

<ButtonGroup label="Draft actions, launching">
	<Button variant="primary" loading>Launch</Button>
	<Button disabled>Edit</Button>
	<Button variant="danger" disabled>Discard</Button>
</ButtonGroup>
<Text size="xs" tone="muted">collapseLabels="container" (drag the handle under 30rem)</Text>
<div class="cq">
	<ButtonGroup label="Draft actions, collapsing" collapseLabels="container">
		<Button variant="primary"><Icon name="play" /><span data-label>Launch</span></Button>
		<Button><Icon name="edit" /><span data-label>Edit</span></Button>
		<Button variant="danger"><Icon name="trash" /><span data-label>Discard</span></Button>
	</ButtonGroup>
</div>
<Text size="xs" tone="muted">long labels in a 14rem box</Text>
<div class="narrow">
	<ButtonGroup label="Release actions">
		<Button variant="primary">Publish to every region</Button>
		<Button>Schedule for later</Button>
		<Button variant="danger">Cancel</Button>
	</ButtonGroup>
</div>

<style>
	.cq {
		container-type: inline-size;
	}
	.narrow {
		max-width: 14rem;
	}
</style>
