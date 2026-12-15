<script>
	import Dot from '../../../../src/lib/components/atoms/Dot.svelte';

	let { shadow = '' } = $props();
</script>

<main>
	<p>Artists</p>
	<Dot color="#d81b60" glow label="Jazz" />
	<Dot color="#2e7d32" glow style={shadow ? `box-shadow: ${shadow};` : undefined} />
</main>
