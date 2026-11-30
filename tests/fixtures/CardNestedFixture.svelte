<script lang="ts">
	import Card from '#lib/components/atoms/Card.svelte';

	let {
		log,
		extra = false
	}: { log: string[]; extra?: boolean } = $props();
</script>

<Card id="nested" interactive onclick={() => log.push('nested')}>
	<span id="nested-body">body</span>
	<button id="nested-btn" type="button" onclick={() => log.push('nested-btn')}>delete</button>
</Card>
<Card id="plain" interactive onclick={() => log.push('plain')}>
	<span>plain</span>
	{#if extra}<a id="late-link" href="#x">late</a>{/if}
</Card>
<Card id="tracked" interactive onclick={() => log.push('tracked')} onkeydown={(e) => log.push(`key:${e.key}`)}>
	<span>tracked</span>
</Card>
<Card
	id="blocked"
	interactive
	onclick={() => log.push('blocked')}
	onkeydown={(e) => {
		log.push(`blocked-key:${e.key}`);
		e.preventDefault();
	}}
>
	<span>blocked</span>
</Card>
<Card id="native" as="button" onclick={() => log.push('native')} onkeydown={(e) => log.push(`native-key:${e.key}`)}>
	native
</Card>
