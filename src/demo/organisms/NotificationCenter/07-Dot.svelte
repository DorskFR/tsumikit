<script module>
	export const meta = {
		title: 'A dot without a number',
		caption: 'dot marks the bell while the count is 0; dotLabel joins its accessible name. A count takes its place. The items link somewhere, so they show a chevron.',
		layout: 'row'
	};
</script>

<script lang="ts">
	import { Button, NotificationCenter, type NotificationData } from '@dorsk/tsumikit';
	import { older } from './data';

	const items: NotificationData[] = older(1, 4).map((i) => ({ ...i, href: `https://example.com/reports/${i.id}` }));
	let waiting = $state(false);
</script>

<NotificationCenter {items} unread={waiting ? 2 : 0} dot dotLabel="new reports" />
<NotificationCenter {items} unread={waiting ? 2 : 0} dot dotLabel="new reports" sheet />
<Button onclick={() => (waiting = !waiting)}>{waiting ? 'Clear the count' : 'Two items arrive'}</Button>
