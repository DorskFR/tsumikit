<script lang="ts">
	import Prose from '../../src/lib/components/molecules/Prose.svelte';

	const html = `<pre><code>${'const value = compute_something_long(argument_one, argument_two); '.repeat(4)}</code></pre>`;
</script>

<div id="scroll" style="width: 20rem"><Prose {html} /></div>
<div id="wrap" style="width: 20rem"><Prose {html} wrap /></div>
