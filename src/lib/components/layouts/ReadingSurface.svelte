<script lang="ts" module>
	export type Paper = 'light' | 'sepia' | 'dark';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		paper = 'light',
		as = 'div',
		class: klass = '',
		children,
		...rest
	}: {
		/** Paper colours for this region only; the app around it keeps its theme. */
		paper?: Paper;
		as?: 'div' | 'article' | 'section' | 'main';
		class?: string;
		children?: Snippet;
		[key: string]: unknown;
	} = $props();
</script>

<svelte:element this={as} data-tsu="ReadingSurface" data-paper={paper} class="rs {klass}" {...rest}>
	{@render children?.()}
</svelte:element>

<style>
	.rs {
		background: var(--bg);
		color: var(--text);
		border-radius: var(--r-md);
		padding: var(--sp-6) var(--sp-4);
	}
</style>
