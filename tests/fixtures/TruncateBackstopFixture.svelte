<script lang="ts">
	import Truncate from '../../src/lib/components/molecules/Truncate.svelte';
</script>

<p id="box" style="width: 100px">id: <Truncate text="a-very-long-resource-identifier-for-the-eu-west-1-cluster" max={40} /></p>
