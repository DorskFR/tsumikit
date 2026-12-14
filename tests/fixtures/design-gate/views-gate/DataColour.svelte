<script>
	let { mark = 'color', colour = '#123457', chrome = false } = $props();
</script>

<main>
	<h1>Labels</h1>
	<p><span class="dot" data-tsu-data={mark || undefined} style:background-color={colour}></span> Jazz</p>
	{#if chrome}
		<p class="chrome" data-tsu-data="color">Kit chrome</p>
	{/if}
</main>

<style>
	.dot {
		display: inline-block;
		width: 8px;
		height: 8px;
	}
</style>
