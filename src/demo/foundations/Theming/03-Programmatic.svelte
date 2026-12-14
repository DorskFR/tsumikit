<script module>
	export const meta = {
		title: 'Driving the store from code',
		caption: 'theme.all lists built-ins and registered themes; theme.set(id), theme.toggle() and theme.next read and write the same persisted preference. An app that stores the preference itself calls theme.configure({ persist: false }) before the first render, replays it with theme.hydrate(pref) and listens on theme.onchange.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Button, Cluster, Swatch, Text, theme } from '@dorsk/tsumikit';
</script>

<Cluster>
	<Button size="sm" onclick={() => theme.toggle()}>Toggle to {theme.next.label}</Button>
	<Button size="sm" variant="ghost" onclick={() => theme.set('dark')}>Reset to Dark</Button>
	<Text size="sm" tone="muted">{theme.all.length} themes registered</Text>
</Cluster>
<Cluster gap="var(--sp-3)">
	{#each theme.all as t (t.id)}
		<Swatch size="lg" color={t.themeColor ?? 'var(--bg)'} label={t.label} interactive selected={theme.current === t.id} onclick={() => theme.set(t.id)}>{t.icon ?? theme.fallbackIcon}</Swatch>
	{/each}
</Cluster>
