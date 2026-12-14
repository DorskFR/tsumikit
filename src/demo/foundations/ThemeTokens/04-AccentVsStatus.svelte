<script module>
	export const meta = {
		title: 'Accent vs status',
		caption: 'One accent for the primary action, active item and focus; green, amber and red are for status only. Switch theme to compare palettes: every built-in keeps its accent clear of the status hues.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Badge, Button } from '@dorsk/tsumikit';
</script>

<div class="live">
	<Button variant="primary">Save changes</Button>
	<Badge tone="ok">Deployed</Badge>
	<Badge tone="warn">Degraded</Badge>
	<Badge tone="danger">Failed</Badge>
</div>

<style>
	.live {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-3);
	}
</style>
