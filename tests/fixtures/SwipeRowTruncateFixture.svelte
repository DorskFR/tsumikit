<script lang="ts">
	import SwipeRow from '../../src/lib/components/molecules/SwipeRow.svelte';

	const archive = { label: 'Archive this conversation and every attachment it holds forever', onaction: () => {} };
</script>

<button type="button" id="before">before</button>
<div id="row" style="width: 200px"><SwipeRow trailingAction={archive}><p>Message</p></SwipeRow></div>
