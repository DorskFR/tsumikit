<script>
	import * as K from '@dorsk/tsumikit';
	let { share, queue } = $props();
</script>

{#snippet toolbar()}
	<nav class="crumbs"><a href="/">Home</a><a href="/music">Music</a></nav>
{/snippet}

{@render toolbar()}
<K.DetailHeader title="Album" />
<ol class="tracks"></ol>
