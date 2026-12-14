<script>
	import { PageShell as Shell } from '@dorsk/tsumikit';
	let { ready } = $props();
</script>

<Shell>
	{#if ready}
		<section style="margin: 0 var(--sp-6)"><h2>About</h2></section>
	{/if}
</Shell>
