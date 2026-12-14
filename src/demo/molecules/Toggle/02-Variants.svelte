<script module>
	export const meta = {
		title: 'Shapes, sizes, tones and row sharing',
		caption: 'pill rounds the chip; tone recolours the pressed tint; size sm (default), md, lg; grow shares a row equally; shrink={false} keeps intrinsic width.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, Stack, Text, Toggle } from '@dorsk/tsumikit';

	let bold = $state(true);
	let italic = $state(false);
	let code = $state(false);
	let tab = $state('files');
</script>

<Cluster align="end" data-floor-showcase="every size and shape side by side">
	<Stack gap="var(--sp-1)" align="center"><Toggle pressed={bold} onclick={() => (bold = !bold)}>Bold</Toggle><Text size="xs" tone="muted">sm</Text></Stack>
	<Stack gap="var(--sp-1)" align="center"><Toggle pill pressed={italic} onclick={() => (italic = !italic)}>Italic</Toggle><Text size="xs" tone="muted">sm pill</Text></Stack>
	<Stack gap="var(--sp-1)" align="center"><Toggle size="md" pressed={code} onclick={() => (code = !code)}>Code</Toggle><Text size="xs" tone="muted">md</Text></Stack>
	<Stack gap="var(--sp-1)" align="center"><Toggle size="lg" pill pressed={bold} onclick={() => (bold = !bold)}>Large pill</Toggle><Text size="xs" tone="muted">lg pill</Text></Stack>
</Cluster>
<div class="tabs">
	{#each [['files', 'Files'], ['diff', 'Diff'], ['logs', 'Logs']] as [id, label] (id)}
		<Toggle grow pressed={tab === id} onclick={() => (tab = id)}>{label}</Toggle>
	{/each}
	<Toggle shrink={false} pressed={false} onclick={() => {}}>Pinned width</Toggle>
</div>
<Cluster align="center">
	{#each ['accent', 'neutral', 'ok', 'warn', 'danger', 'info'] as const as tone (tone)}
		<Toggle pressed {tone} onclick={() => {}}>{tone}</Toggle>
	{/each}
</Cluster>

<style>
	.tabs {
		display: flex;
		gap: var(--sp-1);
		max-width: 28rem;
	}
</style>
