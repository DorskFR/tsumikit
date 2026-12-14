<main>
	<h1>Albums</h1>
	<div class="rail">
		{#each Array.from({ length: 12 }, (_, i) => i + 1) as n (n)}
			<a class="card" href="/albums/{n}">Album {n}</a>
		{/each}
	</div>
	<dialog open aria-label="Menu">
		<nav aria-label="Sections">
			<ul>
				<li><a href="/albums">Albums</a></li>
				<li><a href="/artists">Artists</a></li>
				<li><a href="/playlists">Playlists</a></li>
				<li><a href="/recent">Recent</a></li>
			</ul>
		</nav>
	</dialog>
	<div class="actions">
		<button type="button">Play</button>
		<button type="button">Shuffle</button>
	</div>
</main>

<style>
	.rail {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
	.card {
		display: block;
		width: 160px;
		padding: 16px;
	}
</style>
