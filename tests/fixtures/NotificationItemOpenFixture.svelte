<script lang="ts">
	import NotificationItem, {
		type NotificationAction
	} from '../../src/lib/components/molecules/NotificationItem.svelte';

	let { log = [], href }: { log?: string[]; href?: string } = $props();

	const actions: NotificationAction[] = [
		{ id: 'approve', label: 'Approve', variant: 'primary' },
		{ id: 'delete', label: 'Delete', variant: 'danger', requiresConfirm: true }
	];
</script>

<NotificationItem
	title="Deploy approval"
	text="Release 1.2"
	time={0}
	tabindex={0}
	{href}
	{actions}
	onopen={() => log.push('open')}
	onaction={(id) => {
		log.push(`action:${id}`);
	}}
/>
