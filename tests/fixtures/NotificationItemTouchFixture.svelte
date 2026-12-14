<script lang="ts">
	import NotificationItem from '../../src/lib/components/molecules/NotificationItem.svelte';
</script>

<div class="host">
	<NotificationItem
		id="n1"
		title="Deploy of api-gateway to eu-west-1 finished with warnings"
		text="3 pods restarted during the rollout."
		time={Date.now() - 60_000}
		href="#n1"
		ondismiss={() => {}}
	/>
</div>

<style>
	.host {
		width: 360px;
	}
</style>
