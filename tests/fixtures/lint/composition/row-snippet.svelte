<script>
	import * as K from '@dorsk/tsumikit';
	let { share, queue } = $props();
</script>

{#snippet toolbar()}
	<div class="row"><K.Button onclick={share}>Share</K.Button><K.IconButton label="Queue" onclick={queue} /></div>
{/snippet}

{@render toolbar()}
<K.DetailHeader title="Album" />
<ol class="tracks"></ol>
