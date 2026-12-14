<script lang="ts">
	import Prose from '../../src/lib/components/molecules/Prose.svelte';
	import { renderMarkdown } from '../../src/lib/markdown.js';

	const md = `Token: \`sha256:9f12e485513e4d6eb987d81a95cead559f12e485513e4d6eb987d81a95cead55\`

| Six columns | scroll | inside | their block | instead of | widening the page |
|---|---|---|---|---|---|
| api-gateway-eu-west-1 | worker-02-eu-west-1 | cache-01-us-east-1 | postgres-primary | media-transcode | search-index |`;
</script>

<div class="host"><Prose html={renderMarkdown(md)} /></div>

<style>
	.host {
		width: 300px;
	}
</style>
