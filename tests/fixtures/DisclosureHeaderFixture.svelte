<script lang="ts">
	import Badge from '../../src/lib/components/atoms/Badge.svelte';
	import Accordion from '../../src/lib/components/molecules/Accordion.svelte';
	import Disclosure from '../../src/lib/components/molecules/Disclosure.svelte';
	import Dot from '../../src/lib/components/atoms/Dot.svelte';

	const long = 'Quarterly infrastructure review notes for every region and every on-call rotation';
</script>

<div class="host">
	<Disclosure>
		{#snippet header()}<Dot status="active" /><span class="title">{long}</span><Badge size="xs" truncate>2 changed</Badge>{/snippet}
		<p>Body</p>
	</Disclosure>
	<Accordion items={[{ id: 'a', title: long, content: body }]} />
	<Disclosure size="compact" flush>
		{#snippet header()}<span class="title">{long}</span>{/snippet}
		<p>Body</p>
	</Disclosure>
</div>

{#snippet body()}<p>Body</p>{/snippet}

<style>
	.host {
		width: 320px;
	}
</style>
