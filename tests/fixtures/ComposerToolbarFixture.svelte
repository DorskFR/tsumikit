<script lang="ts">
	import Badge from '../../src/lib/components/atoms/Badge.svelte';
	import Composer from '../../src/lib/components/molecules/Composer.svelte';
	import SegmentedControl from '../../src/lib/components/molecules/SegmentedControl.svelte';

	let value = $state('');
	let mode = $state('ask');
</script>

<div class="host">
	<Composer bind:value onsubmit={() => {}} placeholder="Ask">
		{#snippet toolbarStart()}
			<SegmentedControl
				size="sm"
				bind:value={mode}
				label="Mode"
				options={[
					{ value: 'ask', label: 'Ask the whole fleet' },
					{ value: 'plan', label: 'Plan a rollout' },
					{ value: 'edit', label: 'Edit the runbook' }
				]}
			/>
		{/snippet}
		{#snippet toolbarEnd()}<Badge size="xs">opus 5.5</Badge>{/snippet}
	</Composer>
</div>

<style>
	.host {
		width: 360px;
	}
</style>
