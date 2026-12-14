<script module>
	export const meta = {
		title: 'Sizes, tones and the group variant',
		caption: 'size from xs to 2xl, icon with tone, uppercase with a hue swatch, and variant="group" with a lead snippet and a rule to the actions.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Badge, Button, Icon, SectionHeader, Text } from '@dorsk/tsumikit';
</script>

<div class="sections">
	{#each [['xs', 'Extra small'], ['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']] as const as [size, title] (size)}
		<section>
			<SectionHeader {title} {size} level={3} count={3} />
			<Text size="sm" tone="muted">size="{size}"</Text>
		</section>
	{/each}
	<section>
		<SectionHeader title="Extra large" size="xl" level={2} count={3} />
		<Text size="sm" tone="muted">size="xl" at level 2</Text>
	</section>
	<section>
		<SectionHeader title="Failed" icon="warning" tone="danger" count={2} level={3} size="sm" />
		<Text size="sm" tone="muted">api-gateway, cache-01</Text>
	</section>
	<section>
		<SectionHeader title="Healthy" icon="check-circle" tone="ok" count={38} level={3} size="sm" />
		<Text size="sm" tone="muted">38 services answering</Text>
	</section>
	<section>
		<SectionHeader title="Pending" icon="clock" tone="warn" count={5} level={3} size="sm" />
		<Text size="sm" tone="muted">5 rollouts waiting for approval</Text>
	</section>
	<section>
		<SectionHeader label="eu-west-1" uppercase hue={210} count={12} level={3} size="xs" />
		<Text size="sm" tone="muted">12 nodes in the region</Text>
	</section>
	<section>
		<SectionHeader variant="group" title="sakura" count={7} level={3} size="sm">
			{#snippet lead()}<Badge tone="ok" dot size="xs" border={false}>live</Badge>{/snippet}
			{#snippet actions()}
				<Button size="sm" variant="ghost">Sort</Button>
				<Button size="sm" variant="ghost" aria-label="Hide group"><Icon name="eye" size={14} /></Button>
			{/snippet}
		</SectionHeader>
		<Text size="sm" tone="muted">7 sessions in the group</Text>
	</section>
</div>

<style>
	.sections {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--sp-6);
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--sp-2);
	}
</style>
