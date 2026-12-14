<script lang="ts">
	import Carousel from '../../src/lib/components/molecules/Carousel.svelte';
</script>

<Carousel slides={['one', 'two', 'three', 'four']} label="Slides" controls dots>
	{#snippet slide(text)}<p>{text}</p>{/snippet}
</Carousel>
