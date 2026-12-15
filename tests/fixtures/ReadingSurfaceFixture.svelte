<script lang="ts">
	import Link from '../../src/lib/components/atoms/Link.svelte';
	import Text from '../../src/lib/components/atoms/Text.svelte';
	import ReadingSurface from '../../src/lib/components/layouts/ReadingSurface.svelte';
</script>

<header class="chrome">App chrome</header>
{#each ['light', 'sepia', 'dark'] as const as paper (paper)}
	<ReadingSurface {paper} class="paper-{paper}">
		<Text as="p" class="body">Body text</Text>
		<Text as="p" tone="muted" class="muted">Muted text</Text>
		<Link href="#n" class="link">A link</Link>
	</ReadingSurface>
{/each}
