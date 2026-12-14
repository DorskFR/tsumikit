<script>
	import { PageShell as Shell } from '@dorsk/tsumikit';
	let { ready } = $props();
</script>

<Shell>
	{#if ready}
		<section style="margin: var(--sp-6) 0"><h2>About</h2></section>
	{/if}
</Shell>
