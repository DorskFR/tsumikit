<script lang="ts">
	import Artwork from '../../src/lib/components/atoms/Artwork.svelte';
	import SortableList from '../../src/lib/components/molecules/SortableList.svelte';

	type Track = { id: string; title: string; done?: boolean };

	let {
		initial,
		arrows,
		onreorder
	}: {
		initial: Track[];
		arrows?: boolean;
		onreorder?: (keys: string[], move: { key: string; from: number; to: number }) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let items = $state(initial.map((t) => ({ ...t })));
</script>

<main>
	<SortableList
		{items}
		key={(t) => t.id}
		name={(t) => t.title}
		label="Up next"
		{arrows}
		locked={(t) => !!t.done}
		onreorder={(keys, move) => {
			onreorder?.(keys, move);
			items = keys.map((k) => items.find((t) => t.id === k) as Track);
		}}
	>
		{#snippet cover(t)}<Artwork alt="" seed={t.title} />{/snippet}
		{#snippet row(t)}<span class="title">{t.title}</span>{/snippet}
	</SortableList>
</main>
