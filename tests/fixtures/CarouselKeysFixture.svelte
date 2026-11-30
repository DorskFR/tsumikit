<script lang="ts">
	import Carousel from '#lib/components/molecules/Carousel.svelte';
	import SegmentedControl from '#lib/components/molecules/SegmentedControl.svelte';

	let { autoplay = 0 }: { autoplay?: number } = $props();
	let index = $state(0);
	let seg = $state('a');
	const options = [
		{ value: 'a', label: 'A' },
		{ value: 'b', label: 'B' },
		{ value: 'c', label: 'C' }
	];
</script>

<span id="index">{index}</span>
<Carousel slides={[0, 1, 2]} bind:index {autoplay}>
	{#snippet slide(n: number)}
		<div class="panel">
			Slide {n}
			<SegmentedControl {options} bind:value={seg} label="Mode {n}" />
		</div>
	{/snippet}
</Carousel>
