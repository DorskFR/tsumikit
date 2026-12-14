<script lang="ts">
	// Joined action cluster: the child Buttons share one outer radius and a
	// single 1px divider between neighbours. Each segment keeps its own variant,
	// tone, disabled and busy state and its own tab stop. Size, control height
	// and label collapse reach the segments through context; the joins are
	// descendant selectors from this root, as in SplitButton.
	import { setButtonGroupContext } from '#lib/button-group-context.js';
	import type { ControlSize } from '#lib/size.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Own = {
		/** Accessible name of the group ("Draft actions"). */
		label: string;
		/** Default `size` of every segment; a segment's own `size` wins. */
		size?: ControlSize;
		/** Uniform toolbar control height for every segment; follows a sized `Cluster`. */
		control?: boolean;
		/** Hide `[data-label]` children of every segment below 40rem viewport
		 *  (`mobile`) or a 30rem query container (`container`), leaving icons. */
		collapseLabels?: 'never' | 'mobile' | 'container';
		class?: string;
		style?: string;
		/** The segments: `Button`s as direct children. */
		children: Snippet;
	};

	let {
		label,
		size,
		control = false,
		collapseLabels = 'never',
		class: klass = '',
		style: styleProp = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();

	setButtonGroupContext({
		get size() {
			return size;
		},
		get control() {
			return control;
		},
		get collapseLabel() {
			return collapseLabels;
		}
	});
</script>

<div
	{...rest}
	data-tsu="ButtonGroup"
	role="group"
	aria-label={label}
	class="bgroup {klass}"
	style={styleProp}
>
	{@render children()}
</div>

<style>
	/* The group keeps its natural width beside a shrinking neighbour (a row
	   title truncates instead); segments only shrink when the container
	   itself is narrower than the group. */
	.bgroup {
		display: inline-flex;
		flex-shrink: 0;
		align-items: stretch;
		vertical-align: middle;
		max-width: 100%;
		min-width: 0;
	}
	.bgroup > :global(.btn) {
		border-radius: 0;
	}
	/* Labelled segments may shrink below their text width; the label wraps
	   inside the segment instead of pushing the group past its container. */
	.bgroup > :global(.btn:not(.btn-icon, .btn-box, .btn-square, .btn-chip)) {
		min-width: 0;
	}
	.bgroup > :global(.btn:first-child) {
		border-start-start-radius: var(--r-md);
		border-end-start-radius: var(--r-md);
	}
	.bgroup > :global(.btn:last-child) {
		border-start-end-radius: var(--r-md);
		border-end-end-radius: var(--r-md);
	}
	/* A following segment drops its inline-start edge: the predecessor's edge
	   is the single divider and no two boxes overlap. */
	.bgroup > :global(.btn) + :global(.btn) {
		border-inline-start-width: 0;
	}
	/* Between two filled primaries the edges match the fill; paint the divider
	   in the on-accent foreground over the segment's own fill instead. */
	.bgroup > :global(.btn-primary) + :global(.btn-primary) {
		border-inline-start-width: var(--edge-width);
		border-inline-start-color: color-mix(in srgb, var(--text-on-accent) 35%, transparent);
	}
	/* The hovered or focused segment paints above its neighbours, so its
	   focus glow is not covered by the next segment. */
	@media (hover: hover) and (pointer: fine) {
		.bgroup > :global(.btn:hover) {
			z-index: 1;
		}
	}
	.bgroup > :global(.btn:focus-visible) {
		z-index: 2;
	}
	/* Joined segments touch, so a following segment's coarse-pointer hit slab
	   does not grow over its predecessor. */
	@media (pointer: coarse) {
		.bgroup > :global(.btn + .btn)::before,
		.bgroup > :global(.btn + .btn)::after {
			inset-inline-start: 0;
		}
	}
</style>
