<script>
	import { Button, DetailHeader as Header } from '@dorsk/tsumikit';
	let { wide, actions, share, queue } = $props();
</script>

{#if wide}
	<Header title="Album" secondary={actions} />
{/if}
{#if !wide}
	<div class="row"><Button onclick={share}>Share</Button><Button onclick={queue}>Queue</Button></div>
{/if}
