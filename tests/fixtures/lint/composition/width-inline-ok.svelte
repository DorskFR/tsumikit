<script lang="ts">
	import { PageShell } from '@dorsk/tsumikit';
	let { tracks } = $props();
</script>

{#snippet row(t: { title: string })}
	<li style="min-width: min(480px, 100%)">{t.title}</li>
{/snippet}

<PageShell>
	<ol>{#each tracks as t}{@render row(t)}{/each}</ol>
</PageShell>
