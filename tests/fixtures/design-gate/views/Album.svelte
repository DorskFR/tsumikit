<script>
	let { title, tracks } = $props();
	const id = `album-${Math.random().toString(36).slice(2, 8)}`;
	const year = new Date().getUTCFullYear();
</script>

<main aria-labelledby={id}>
	<h1 {id}>{title}</h1>
	<p>{year}</p>
	<img src="/cover.svg" alt="" />
	<ul>
		{#each tracks as track (track)}
			<li>{track}</li>
		{/each}
	</ul>
</main>

<style>
	ul {
		padding: 0;
		background: url('./stripe.svg');
	}
</style>
