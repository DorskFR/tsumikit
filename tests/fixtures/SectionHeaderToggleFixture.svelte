<script lang="ts">
	import SectionHeader from '../../src/lib/components/molecules/SectionHeader.svelte';

	const long = 'Blocked sessions waiting on a reviewer in every region of the fleet';
</script>

<div class="host">
	<SectionHeader title={long} count={12} level={3} size="sm" collapsible open>
		<p>Body</p>
	</SectionHeader>
</div>

<style>
	.host {
		width: 320px;
	}
</style>
