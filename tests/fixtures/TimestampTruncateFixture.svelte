<script lang="ts">
	import Timestamp from '../../src/lib/components/molecules/Timestamp.svelte';
</script>

<div id="flex" style="display: flex; width: 120px"><Timestamp value="2026-06-14T07:30:00.000Z" mode="iso" mono /></div>
<p id="inline" style="width: 120px">At <Timestamp value="2026-06-14T07:30:00.000Z" mode="iso" mono /> it ran.</p>
<div id="modes"><Timestamp value="2026-06-14T07:30:00.000Z" mode="date" selectable /></div>
