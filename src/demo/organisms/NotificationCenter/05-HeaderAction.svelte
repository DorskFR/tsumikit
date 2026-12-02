<script module>
	export const meta = {
		title: 'Clear all in the header',
		caption: 'headerAction puts an icon action in the panel header; markAll={false} hides Mark all read, so the bulk action is a clear-all trash button.',
		layout: 'row'
	};
</script>

<script lang="ts">
	import { NotificationCenter, type NotificationData } from '@dorsk/tsumikit';
	import { seed } from './data';

	let items = $state<NotificationData[]>(seed());
</script>

<NotificationCenter
	{items}
	markAll={false}
	headerAction={{ icon: 'trash', label: 'Clear all', disabled: items.length === 0, onclick: () => (items = []) }}
/>
