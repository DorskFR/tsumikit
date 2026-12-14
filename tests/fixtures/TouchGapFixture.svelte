<script lang="ts">
	import Cluster from '../../src/lib/components/layouts/Cluster.svelte';
	import NavItem from '../../src/lib/components/layouts/NavItem.svelte';
	import Stack from '../../src/lib/components/layouts/Stack.svelte';
	import Toolbar from '../../src/lib/components/layouts/Toolbar.svelte';
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import IconButton from '../../src/lib/components/molecules/IconButton.svelte';
</script>

<div data-probe="toolbar">
<Toolbar label="Format" density="compact">
	<IconButton icon="copy" label="Copy" box="sm" />
	<IconButton icon="edit" label="Edit" box="sm" />
	<IconButton icon="trash" label="Delete" box="sm" />
</Toolbar>
</div>
<div style="width: 11rem" data-probe="cluster">
	<Cluster gap="var(--sp-1)">
		<Button size="sm">One</Button>
		<Button size="sm">Two</Button>
		<Button size="sm">Three</Button>
		<Button size="sm">Four</Button>
	</Cluster>
</div>
<div data-probe="wide">
<Cluster gap="var(--sp-6)">
	<Button size="sm">A</Button>
	<Button size="sm">B</Button>
</Cluster>
</div>
<Stack as="nav" gap="var(--sp-0-5)" aria-label="Folders" data-probe="nav">
	<NavItem label="Inbox" icon="mail" active badge={12} />
	<NavItem label="Sent" icon="send" />
</Stack>
