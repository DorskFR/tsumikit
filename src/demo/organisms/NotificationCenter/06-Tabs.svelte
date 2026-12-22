<script module>
	export const meta = {
		title: 'Tabs',
		caption: 'tabs puts a strip under the header; the parent swaps items, the empty text and the header action per tab. The counts sit on the tabs, unread keeps the total on the bell. The second panel is the sheet.',
		layout: 'row'
	};
</script>

<script lang="ts">
	import { NotificationCenter, type NotificationData } from '@dorsk/tsumikit';
	import { older, seed } from './data';

	let waiting = $state<NotificationData[]>(seed().filter((i) => i.unread));
	let news = $state<NotificationData[]>([...seed().filter((i) => !i.unread), ...older(1, 12)]);
	let tab = $state('waiting');

	const tabs = $derived([
		{ id: 'waiting', label: 'Waiting', count: waiting.length || undefined },
		{ id: 'news', label: 'News', count: news.length || undefined }
	]);
	const clearNews = $derived({ icon: 'trash' as const, label: 'Clear news', disabled: news.length === 0, onclick: () => (news = []) });
</script>

{#each [false, true] as sheet (sheet)}
	<NotificationCenter
		{sheet}
		{tabs}
		bind:tab
		items={tab === 'waiting' ? waiting : news}
		unread={waiting.length}
		markAll={false}
		headerAction={tab === 'news' ? clearNews : undefined}
		emptyTitle={tab === 'waiting' ? 'Nothing is waiting for you' : 'No news'}
		emptyDescription={tab === 'waiting' ? 'Approvals and questions show up here.' : 'Finished jobs and reports show up here.'}
		onaction={(id) => (waiting = waiting.filter((i) => i.id !== id))}
	/>
{/each}
