<script lang="ts">
	import { minWidth } from '#lib/breakpoints.js';
	import { media, mq } from '#lib/media.svelte.js';

	const md = media(minWidth('md'));
</script>

<span data-part="md" data-matches={md.matches}></span>
<span data-part="mq-sm" data-matches={mq.sm}></span>
<span data-part="mq-lg" data-matches={mq.lg}></span>
