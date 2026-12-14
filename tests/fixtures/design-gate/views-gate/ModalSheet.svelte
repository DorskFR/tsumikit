<script>
	let { own = false } = $props();
</script>

<main>
	<h1>Albums</h1>
	<div class="chip-row">
		<a class="chip" href="/a">All</a>
		<a class="chip" href="/b">Recent</a>
		<a class="chip" href="/c">Liked</a>
	</div>
	{#if own}
		<dialog open class="sheet" aria-label="Filters"><button type="button" class="close" aria-label="Close"></button></dialog>
	{:else}
		<dialog class="sheet" aria-label="Filters"><button type="button" class="close" aria-label="Close"></button></dialog>
	{/if}
</main>

<style>
	main {
		margin: 0;
		padding: 0;
	}
	h1 {
		margin: 0;
		height: 40px;
		font-size: 24px;
	}
	.chip-row {
		display: flex;
		gap: 8px;
	}
	.chip {
		display: block;
		width: 96px;
		height: 44px;
	}
	.sheet {
		position: absolute;
		top: 40px;
		left: 0;
		margin: 0;
		padding: 0;
		border: 0;
		width: 200px;
	}
	.close {
		display: block;
		margin-left: 100px;
		position: relative;
		width: 20px;
		height: 20px;
	}
	.close::after {
		content: '';
		position: absolute;
		inset: -12px;
	}
</style>
