<script module>
	export const meta = {
		title: 'Variants, sizes and caret width',
		caption: 'variant default/primary/danger; size sm/md/lg; caret="half" narrows the secondary segment.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, SplitButton, Stack, Text, toasts, type MenuItem } from '@dorsk/tsumikit';

	const formats: MenuItem[] = [
		{ label: 'CSV', icon: 'file-text', onselect: () => toasts.show('Exporting CSV') },
		{ label: 'JSON', icon: 'file', onselect: () => toasts.show('Exporting JSON') },
		{ label: 'PDF report', icon: 'download', onselect: () => toasts.show('Exporting PDF') }
	];
</script>

<Cluster align="center">
	<SplitButton label="Export formats" items={formats} onclick={() => toasts.show('Exported CSV')}>Export</SplitButton>
	<SplitButton variant="primary" label="Export formats" items={formats} onclick={() => toasts.ok('Exported')}>Export</SplitButton>
	<SplitButton variant="ghost" label="Send options" items={formats} onclick={() => toasts.ok('Sent')}>Send</SplitButton>
	<SplitButton variant="danger" label="Delete options" items={formats} onclick={() => toasts.error('Deleted')}>Delete</SplitButton>
</Cluster>
<Cluster align="end" data-floor-showcase="every size side by side">
	{#each ['sm', 'md', 'lg'] as const as size (size)}
		<Stack gap="var(--sp-1)" align="center">
			<SplitButton {size} label="Export formats" items={formats} onclick={() => toasts.ok('Exported')}>
				Export
			</SplitButton>
			<Text size="xs" tone="muted">{size}</Text>
		</Stack>
	{/each}
</Cluster>
<Cluster align="end" data-floor-showcase="half caret at two sizes">
	<Stack gap="var(--sp-1)" align="center">
		<SplitButton caret="half" label="Export formats" items={formats} onclick={() => toasts.show('Exported')}>Half caret</SplitButton>
		<Text size="xs" tone="muted">md</Text>
	</Stack>
	<Stack gap="var(--sp-1)" align="center">
		<SplitButton caret="half" size="lg" label="Export formats" items={formats} onclick={() => toasts.ok('Exported')}>
			Large
		</SplitButton>
		<Text size="xs" tone="muted">lg</Text>
	</Stack>
</Cluster>
