<script lang="ts">
	import NotificationCenter from '../../src/lib/components/organisms/NotificationCenter.svelte';
	import NotificationItem from '../../src/lib/components/molecules/NotificationItem.svelte';

	let { live }: { live: Record<string, any> } = $props();
	const log = (...args: unknown[]) => live.log.push(args);
</script>

{#if live.kind === 'item'}
	<NotificationItem
		title={live.title ?? 'Deploy approval'}
		text={live.text}
		time={live.time ?? Date.now()}
		unread={live.unread}
		state={live.state}
		actions={live.actions}
		compact={live.compact}
		href={live.href}
		onaction={(id) => {
			log('action', id);
			return live.onaction?.(id);
		}}
		onopen={() => log('open')}
		ondismiss={live.dismissable ? () => log('dismiss') : undefined}
	/>
{:else}
	<button id="outside">outside</button>
	<NotificationCenter
		items={live.items ?? []}
		compact={live.compact}
		unread={live.unread}
		dot={live.dot}
		dotLabel={live.dotLabel}
		ondismiss={live.dismissable ? (id) => log('dismiss', id) : undefined}
		onitemopen={(id) => live.logOpen && log('itemopen', id)}
		bind:open={live.open}
		sheet={live.sheet ?? false}
		bell={live.bell ?? true}
		filters={live.filters}
		tabs={live.tabs}
		bind:tab={live.tab}
		emptyTitle={live.emptyTitle}
		onvisible={live.onvisible}
		ontabchange={(id) => {
			log('tabchange', id);
			if (live.itemsByTab) live.items = live.itemsByTab[id];
		}}
		hasMore={live.hasMore}
		loading={live.loading}
		markAll={live.markAll ?? true}
		headerAction={live.clearAll
			? { icon: 'trash', label: 'Clear all', disabled: live.items?.length === 0, onclick: () => log('clearall') }
			: undefined}
		onaction={(itemId, actionId) => {
			log('action', itemId, actionId);
			if (live.answer) live.items = live.answer(live.items, itemId);
		}}
		onread={(id) => log('read', id)}
		onreadall={() => log('readall')}
		onopenchange={(o) => log('openchange', o)}
		onloadmore={() => log('loadmore')}
	/>
{/if}
