<script lang="ts">
	import Prose from '../../src/lib/components/molecules/Prose.svelte';

	const html =
		'<p>one</p><p>two</p><ul><li>a</li></ul><p>three</p><ol><li>b</li></ol><blockquote>q</blockquote><pre><code>c</code></pre><p>four</p><h2>h</h2><p>five</p>';
</script>

<div id="normal"><Prose {html} /></div>
<div id="compact"><Prose compact {html} /></div>
