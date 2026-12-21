<main>
	<h1>Settings</h1>
	<div role="radiogroup" aria-label="Density">
		<button type="button" role="radio" aria-checked="true">Compact</button>
		<button type="button" role="radio" aria-checked="false">Cosy</button>
	</div>
	<div role="listbox" aria-label="Sort">
		<button type="button" role="option" aria-selected="true">Newest</button>
		<button type="button" role="option" aria-selected="false">Oldest</button>
	</div>
	{#each ['Shipping', 'Returns', 'Warranty'] as topic (topic)}
		<div><button type="button" aria-expanded="false" aria-controls="faq-{topic}">{topic}</button></div>
		<div id="faq-{topic}" hidden>{topic} details</div>
	{/each}
	<div data-floor-showcase="button sizes, variant catalog">
		<div><button type="button">Small</button><button type="button">Medium</button></div>
		<div><button type="button">Large</button><button type="button">Huge</button></div>
	</div>
	<div data-tsu="InputGroup" class="ig">
		<div class="ig-field"><textarea aria-label="Message"></textarea></div>
		<div class="ig-adorn ig-trailing"><button type="button">Send</button></div>
	</div>
	<ul>
		{#each ['First', 'Second', 'Third'] as comment (comment)}
			<li><div><button type="button">Reply to {comment}</button><button type="button">Hide {comment}</button></div></li>
		{/each}
	</ul>
	<div role="table" aria-label="Threads">
		{#each ['Alpha', 'Beta'] as thread (thread)}
			<div role="row"><button type="button">Open {thread}</button></div>
		{/each}
	</div>
	<div class="actions">
		<button type="button">Export</button>
		<button type="button">Share</button>
	</div>
	<div class="actions">
		<button type="button">Save</button>
		<button type="button">Cancel</button>
	</div>
</main>
