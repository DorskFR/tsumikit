<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, secondary = [], children }: { title: string; secondary?: unknown[]; children?: Snippet } = $props();
</script>

<header data-title={title} data-count={secondary.length}>{@render children?.()}</header>
