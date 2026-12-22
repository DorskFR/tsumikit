<script lang="ts">
	import * as K from '@dorsk/tsumikit';
	import { Stack, Cluster as Row, Card } from '@dorsk/tsumikit';
	let { wide = false } = $props();
	const ink = 'var(--color-danger)';
</script>

<Stack gap="3" />
<Stack gap="md" />
<Row gap="sm lg" />
<Card gap={wide ? '16' : '0'} />
<K.Stack gap={wide ? 'xl' : 'var(--sp-2)'} />
<Stack gap="--sp-4" />
<p style="color: var(--text-mutd)" style:margin="var(--sp-7)">{ink}</p>
<Stack gap="var(--sp-5)" />

<style>
	p {
		border-radius: var(--radius-md);
		font-size: var(--fs-md, 1rem);
		opacity: var(--only-read);
		padding: var(--sp-1-5) var(--space-md);
	}
</style>
