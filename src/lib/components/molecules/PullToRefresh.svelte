<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// Pull-down-to-refresh scroll container. The pull only starts from
	// `scrollTop === 0` with a touch or pen pointer, the distance is damped so
	// the indicator asymptotically approaches twice the threshold, and a release
	// past the threshold awaits `onrefresh` while a Spinner holds the slot.
	// Mouse and keyboard users refresh through the page's own control.
	import type { Snippet } from 'svelte';
	import { scrollFocus } from '#lib/scroll-focus.js';
	import Icon from '../atoms/Icon.svelte';
	import Spinner from '../atoms/Spinner.svelte';
	import { playSound } from '../../sound';

	let {
		children,
		onrefresh,
		threshold = 72,
		label = kitLabel('refreshing'),
		pullLabel = kitLabel('pullToRefresh'),
		releaseLabel = kitLabel('releaseToRefresh'),
		disabled = false,
		sound = true,
		class: klass = '',
		...rest
	}: {
		children?: Snippet;
		/** Awaited after a release past the threshold; the spinner shows until it settles. */
		onrefresh?: () => Promise<void> | void;
		/** Damped pull distance (px) that arms the refresh. */
		threshold?: number;
		/** Announced through the live region while `onrefresh` is pending. */
		label?: string;
		pullLabel?: string;
		releaseLabel?: string;
		disabled?: boolean;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		class?: string;
		[key: string]: unknown;
	} = $props();

	const SLOP = 6;

	let scroller: HTMLElement | undefined;
	let offset = $state(0);
	let pending = $state(false);
	let pulling = $state(false);
	let press: { id: number; y: number } | null = null;

	const ready = $derived(pulling && offset >= threshold);
	const phase = $derived(pending ? 'refreshing' : ready ? 'ready' : pulling ? 'pulling' : 'idle');
	const progress = $derived(Math.min(1, offset / Math.max(1, threshold)));

	function damp(dy: number) {
		const max = threshold * 2;
		return max * (1 - Math.exp(-dy / max));
	}

	function onpointerdown(e: PointerEvent) {
		if (disabled || pending || press) return;
		if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
		if (!scroller || scroller.scrollTop > 0) return;
		press = { id: e.pointerId, y: e.clientY };
		addEventListener('pointermove', onpointermove);
		addEventListener('pointerup', onpointerup);
		addEventListener('pointercancel', onpointercancel);
	}

	function onpointermove(e: PointerEvent) {
		if (!press || e.pointerId !== press.id) return;
		const dy = e.clientY - press.y;
		if (!pulling) {
			if (dy < -SLOP || (scroller && scroller.scrollTop > 0)) return release();
			if (dy < SLOP) return;
			pulling = true;
		}
		const wasReady = ready;
		offset = dy > 0 ? damp(dy) : 0;
		if (ready && !wasReady) playSound('tick', sound);
	}

	function onpointerup(e: PointerEvent) {
		if (!press || e.pointerId !== press.id) return;
		const fire = ready;
		release();
		if (fire) void refresh();
	}

	function onpointercancel(e: PointerEvent) {
		if (!press || e.pointerId !== press.id) return;
		release();
	}

	function release() {
		press = null;
		pulling = false;
		if (!pending) offset = 0;
		removeEventListener('pointermove', onpointermove);
		removeEventListener('pointerup', onpointerup);
		removeEventListener('pointercancel', onpointercancel);
	}

	async function refresh() {
		if (pending) return;
		pending = true;
		offset = threshold;
		try {
			await onrefresh?.();
		} finally {
			pending = false;
			offset = 0;
		}
	}

	function scrollRoot(el: HTMLElement) {
		scroller = el;
		const block = (e: TouchEvent) => {
			if (pulling) e.preventDefault();
		};
		el.addEventListener('touchmove', block, { passive: false });
		return () => {
			el.removeEventListener('touchmove', block);
			release();
			scroller = undefined;
		};
	}
</script>

<div
	data-tsu="PullToRefresh"
	data-state={phase}
	class="ptr {klass}"
	class:pulling
	class:pending
	aria-busy={pending || undefined}
	{onpointerdown}
	{@attach scrollRoot}
	{@attach scrollFocus(() => kitLabel('scrollArea'))}
	{...rest}
>
	<div
		class="ptr-indicator"
		aria-hidden="true"
		style:height="{threshold}px"
		style:translate="0 calc({offset}px - 100%)"
		style:opacity={progress}
	>
		{#if pending}
			<Spinner decorative />
		{:else}
			<Icon name="arrow-down" class="ptr-arrow" style="rotate: {180 * progress}deg" />
		{/if}
	</div>
	<div class="ptr-status sr-only" role="status" aria-live="polite">
		{#if pending}{label}{:else if ready}{releaseLabel}{:else if pulling}{pullLabel}{/if}
	</div>
	<div class="ptr-content" style:translate="0 {offset}px">
		{@render children?.()}
	</div>
</div>

<style>
	.ptr {
		position: relative;
		overflow-y: auto;
		overscroll-behavior-y: contain;
		-webkit-overflow-scrolling: touch;
		touch-action: pan-y;
	}
	.ptr:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.ptr-content {
		transition: translate var(--dur-exit-slow) var(--ease-out);
	}
	.pulling .ptr-content {
		transition: none;
	}
	.ptr-indicator {
		position: absolute;
		inset: 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-muted);
		transition:
			translate var(--dur-exit-slow) var(--ease-out),
			opacity var(--dur-exit-slow) var(--ease-out);
		pointer-events: none;
	}
	.pulling .ptr-indicator {
		transition: none;
	}
	.ptr-indicator :global(.ptr-arrow) {
		transition: rotate var(--dur-base) var(--ease);
	}
	@media (prefers-reduced-motion: reduce) {
		.ptr-indicator :global(.ptr-arrow) {
			rotate: none !important;
		}
	}
	.pending .ptr-indicator {
		color: var(--accent);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
