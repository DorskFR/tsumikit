<script lang="ts">
	// Joined action cluster: the child Buttons share one outer radius and a
	// single 1px divider between neighbours. Each segment keeps its own variant,
	// tone, disabled and busy state and its own tab stop. Size, control height
	// and label collapse reach the segments through context; the joins are
	// descendant selectors from this root, as in SplitButton.
	import { onMount, tick } from 'svelte';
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
		/** `auto` reacts once a label no longer fits: segments drop to their icon when
		 *  each has one beside a `[data-label]`, else they stack. `mobile` (below a 40rem
		 *  viewport) and `container` (a 30rem query container) hide `[data-label]` at a
		 *  fixed width; `never` keeps the labels and cuts them. */
		collapseLabels?: 'auto' | 'never' | 'mobile' | 'container';
		class?: string;
		style?: string;
		/** The segments: `Button`s as direct children. */
		children: Snippet;
	};

	let {
		label,
		size,
		control = false,
		collapseLabels = 'auto',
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
			if (collapseLabels !== 'auto') return collapseLabels;
			return fit === 'icons' ? 'always' : 'never';
		}
	});

	let el: HTMLDivElement;
	let fit = $state<'labels' | 'icons' | 'stack'>('labels');
	const stacked = $derived(collapseLabels === 'auto' && fit === 'stack');

	onMount(() => {
		const parent = el.parentElement;
		if (!parent || typeof ResizeObserver === 'undefined') return;
		let needed = 0;
		const labelOf = (segment: Element) => segment.querySelector<HTMLElement>(':scope > .btn-label');
		const room = () => {
			const style = getComputedStyle(parent);
			return parent.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
		};
		const sync = () => {
			if (collapseLabels !== 'auto' || !el.offsetWidth) return;
			if (fit !== 'labels') {
				if (room() >= needed) fit = 'labels';
				return;
			}
			const segments = Array.from(el.children);
			const cut = segments.reduce((sum, segment) => {
				const label = labelOf(segment);
				return sum + (label ? Math.max(0, label.scrollWidth - label.clientWidth) : 0);
			}, 0);
			if (cut <= 1) return;
			needed = Math.ceil(el.getBoundingClientRect().width + cut);
			const iconic = segments.every(
				(segment) =>
					!labelOf(segment) ||
					(segment.querySelector('[data-label]') && segment.querySelector('.btn-label > .icon, .btn-glyph'))
			);
			fit = iconic ? 'icons' : 'stack';
		};
		const resize = new ResizeObserver(sync);
		resize.observe(el);
		resize.observe(parent);
		// New content has a new natural width: measure it again from the labels.
		const mutate = new MutationObserver(() => {
			fit = 'labels';
			tick().then(sync);
		});
		mutate.observe(el, { childList: true, characterData: true, subtree: true });
		return () => {
			resize.disconnect();
			mutate.disconnect();
		};
	});
</script>

<div
	{...rest}
	data-tsu="ButtonGroup"
	role="group"
	aria-label={label}
	class="bgroup {klass}"
	class:bgroup-stacked={stacked}
	style={styleProp}
	bind:this={el}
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
	/* Labelled segments may shrink below their text width: the label is cut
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
	.bgroup-stacked {
		flex-direction: column;
	}
	.bgroup-stacked > :global(.btn.btn.btn) {
		width: auto;
		border-radius: 0;
	}
	.bgroup-stacked > :global(.btn.btn.btn:first-child) {
		border-start-start-radius: var(--r-md);
		border-start-end-radius: var(--r-md);
	}
	.bgroup-stacked > :global(.btn.btn.btn:last-child) {
		border-end-start-radius: var(--r-md);
		border-end-end-radius: var(--r-md);
	}
	.bgroup-stacked > :global(.btn.btn + .btn) {
		border-inline-start-width: var(--edge-width);
		border-block-start-width: 0;
	}
	/* Between two filled primaries the edges match the fill; paint the divider
	   in the on-accent foreground over the segment's own fill instead. */
	.bgroup > :global(.btn-primary) + :global(.btn-primary) {
		border-inline-start-width: var(--edge-width);
		border-inline-start-color: color-mix(in srgb, var(--text-on-accent) 35%, transparent);
	}
	.bgroup-stacked > :global(.btn-primary.btn-primary.btn-primary + .btn-primary) {
		border-inline-start-color: var(--btn-primary-edge);
		border-block-start: var(--edge-width) solid color-mix(in srgb, var(--text-on-accent) 35%, transparent);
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
