<script lang="ts">
	import { Button, Field, Input, Modal } from '@dorsk/tsumikit';

	let { name }: { name: string } = $props();
</script>

<Modal open title="Rename playlist">
	{#snippet body()}
		<Field label="Name" for="rename-name"><Input id="rename-name" value={name} /></Field>
	{/snippet}
	{#snippet footer()}
		<Button>Cancel</Button>
		<Button variant="primary">Save</Button>
	{/snippet}
</Modal>
