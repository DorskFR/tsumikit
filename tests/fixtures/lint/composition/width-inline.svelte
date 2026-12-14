<script lang="ts">
	import { PageShell } from '@dorsk/tsumikit';
	let { tracks } = $props();
</script>

{#snippet row(t: { title: string })}
	<li style="min-width: 480px">{t.title}</li>
{/snippet}

<PageShell>
	<ol>{#each tracks as t}{@render row(t)}{/each}</ol>
</PageShell>
