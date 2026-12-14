<script module>
	export const meta = {
		title: 'Variants and boxes',
		caption: 'variant picks the Button chrome; box="xs|sm|md|lg" makes a square icon-only control; showLabel overrides.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, CopyButton, Stack, Text } from '@dorsk/tsumikit';

	const hash = '7f3c9e2a';
</script>

<Cluster align="center">
	<CopyButton text={hash} />
	<CopyButton text={hash} variant="default" />
	<CopyButton text={hash} variant="primary" label="Copy hash" />
	<CopyButton text={hash} variant="danger" label="Copy error id" />
</Cluster>
<Cluster align="end" data-floor-showcase="every box size side by side">
	{#each ['xs', 'sm', 'md', 'lg'] as const as box (box)}
		<Stack gap="var(--sp-1)" align="center"><CopyButton text={hash} {box} /><Text size="xs" tone="muted">{box}</Text></Stack>
	{/each}
	<Stack gap="var(--sp-1)" align="center"><CopyButton text={hash} box="sm" showLabel /><Text size="xs" tone="muted">showLabel</Text></Stack>
</Cluster>
