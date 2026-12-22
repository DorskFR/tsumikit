<script lang="ts">
	import Metric from '../../src/lib/components/molecules/Metric.svelte';
</script>

<div id="tile" style="width: 200px"><Metric label="Transferred" value="1,284,311,042" unit="bytes transferred since midnight" /></div>
<div id="tap" style="width: 300px"><Metric label="Alerts" value={7} sub="since Monday" onclick={() => {}} /></div>
<div id="head" style="width: 180px; font-size: 200%"><Metric label="Latency" value={412} unit="ms" icon="clock" /></div>
