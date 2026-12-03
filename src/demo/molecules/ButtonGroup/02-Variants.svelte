<script module>
	export const meta = {
		title: 'Variants, tones and sizes',
		caption: 'each segment keeps its own variant and tone; size sm/md/lg on the group sizes every segment, and a segment\'s own size still wins.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { ButtonGroup, Button, Cluster, Icon } from '@dorsk/tsumikit';
</script>

<Cluster align="center">
	<ButtonGroup label="Document">
		<Button>Open</Button>
		<Button>Duplicate</Button>
		<Button>Rename</Button>
	</ButtonGroup>
	<ButtonGroup label="Deploy">
		<Button variant="primary">Deploy</Button>
		<Button variant="primary">Promote</Button>
	</ButtonGroup>
	<ButtonGroup label="Review">
		<Button tone="ok"><Icon name="check" />Approve</Button>
		<Button tone="warn">Request changes</Button>
		<Button variant="danger"><Icon name="x" />Reject</Button>
	</ButtonGroup>
</Cluster>
{#each ['sm', 'md', 'lg'] as const as size (size)}
	<ButtonGroup label="Draft actions, {size}" {size}>
		<Button variant="primary"><Icon name="play" />Launch</Button>
		<Button><Icon name="edit" />Edit</Button>
		<Button variant="danger"><Icon name="trash" />Discard</Button>
		<Button square aria-label="More"><Icon name="more" /></Button>
	</ButtonGroup>
{/each}
