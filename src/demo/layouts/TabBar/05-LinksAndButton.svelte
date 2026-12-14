<script module>
	export const meta = {
		title: 'Links plus a More button',
		caption: 'Mix links with a button: the bar stays a nav, links carry aria-current and the button is a plain button in the Tab order, announcing the sheet it opens through haspopup and expanded.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Drawer, NavItem, Stack, TabBar, type TabBarItem } from '@dorsk/tsumikit';

	let more = $state(false);
	const items: TabBarItem[] = $derived([
		{ id: 'home', label: 'Home', icon: 'home', href: '#tab-bar' },
		{ id: 'search', label: 'Search', icon: 'search', href: '#tab-bar' },
		{ id: 'library', label: 'Library', icon: 'book', href: '#tab-bar', badge: 3 },
		{ id: 'inbox', label: 'Inbox', icon: 'bell', href: '#tab-bar' },
		{ id: 'more', label: 'More', icon: 'menu', haspopup: 'dialog', expanded: more }
	]);
</script>

<TabBar
	{items}
	value="library"
	placement="inline"
	label="Main"
	onselect={(id) => {
		if (id === 'more') more = true;
	}}
/>
<Drawer side="bottom" title="More" icon="menu" open={more} onclose={() => (more = false)}>
	<Stack gap="var(--sp-1)">
		<NavItem href="#tab-bar" icon="settings" label="Settings" />
		<NavItem href="#tab-bar" icon="help" label="Help" />
		<NavItem href="#tab-bar" icon="log-out" label="Sign out" />
	</Stack>
</Drawer>
