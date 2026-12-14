<script lang="ts">
	// Page column that owns the horizontal gutter, the reading width and the
	// vertical gap between sections. A Container or PageShell nested inside
	// renders flush, so a section cannot add a second page inset.
	import type { Snippet } from 'svelte';
	import { inPageShell, setPageShell } from '#lib/page-shell-context.js';

	let {
		as = 'div',
		size,
		class: klass = '',
		children,
		...rest
	}: {
		as?: 'div' | 'main' | 'article';
		/** Max width of the column (any CSS length), or `'none'` to fill. Defaults to --content-max. */
		size?: string | 'none';
		class?: string;
		children?: Snippet;
		[key: string]: unknown;
	} = $props();

	const nested = inPageShell();
	setPageShell();
</script>

<svelte:element this={as} data-tsu="PageShell" class="page-shell {klass}" class:nested {...rest}>
	<div class="ps-column" style:max-width={size === 'none' ? 'none' : size}>
		{@render children?.()}
	</div>
</svelte:element>

<style>
	.ps-column {
		display: flex;
		flex-direction: column;
		gap: var(--sp-8);
		max-width: var(--content-max);
		margin-inline: auto;
		padding: var(--sp-6) max(var(--sp-4), var(--safe-right)) var(--sp-12) max(var(--sp-4), var(--safe-left));
	}
	.ps-column > :global(*) {
		min-width: 0;
	}
	@media (min-width: 40rem) {
		.ps-column {
			padding-inline: max(var(--sp-6), var(--safe-left)) max(var(--sp-6), var(--safe-right));
		}
	}
	@media (min-width: 64rem) {
		.ps-column {
			padding-inline: max(var(--sp-8), var(--safe-left)) max(var(--sp-8), var(--safe-right));
		}
	}
	.nested > .ps-column {
		max-width: none;
		margin-inline: 0;
		padding: 0;
	}
</style>
