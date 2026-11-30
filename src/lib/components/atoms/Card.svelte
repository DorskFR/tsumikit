<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { canonicalTone, type Tone as SharedTone } from '#lib/tone.js';
	// Elevated surface primitive — the canonical card/panel container. Owns its
	// background/border/radius/padding from theme tokens. `tap` adds the
	// interactive hover/active affordance for tappable list items (e.g. session
	// rows); `as` lets it be a button/anchor when the whole surface is clickable.
	// `padding` dials the inner spacing (none/sm/md/lg) for denser cards.
	// `tone` tints the surface itself (border + faint background wash) with a
	// semantic hue for inline banners; `neutral` is the plain card, separated
	// from the page by shade alone unless `border` asks for a frame;
	// `attention` adds a left bar for needs-input rows.
	//
	// `interactive` makes a non-button/anchor card keyboard-operable
	// (role=button, tabindex, Enter/Space) and ignores clicks originating from
	// nested interactive elements so inner buttons/links keep working. A card
	// that contains nested controls stays click-only (no role/tabindex), so the
	// inner controls are not flattened inside a button.
	//
	// `stacked` fakes a pile of cards by drawing two layers peeking out below
	// (and optionally to the right) via pseudo-elements. `stackTone` tints those
	// back layers with a semantic hue (e.g. `info` for a blue stack); `neutral`
	// keeps them on the plain border colour. `stackY`/`stackX` set the per-layer
	// vertical / horizontal offset in px (vertical spacing stays even across the
	// 3 borders); horizontal defaults to a tiny 2px peek.
	//
	// `header`/`footer` snippets (or the `title`/`subtitle`/`actions` sugar,
	// which renders a SectionHeader) sit outside the padded body behind a
	// divider; `gap` stacks children as a flex column without a wrapper.
	import type { Snippet } from 'svelte';
	import SectionHeader from '../molecules/SectionHeader.svelte';

	type Tone = SharedTone | 'attention';

	type Own = {
		/** Polymorphic attributes for `as="a"` / `as="button"`. */
		href?: string;
		target?: string;
		rel?: string;
		type?: 'button' | 'submit' | 'reset';
		tap?: boolean;
		interactive?: boolean;
		/** Flush list row: square corners, no shadow; hover is a wash with no edge ring, lift or press scale. */
		row?: boolean;
		as?: 'div' | 'button' | 'a' | 'li' | 'section' | 'form';
		padding?: 'none' | 'sm' | 'md' | 'lg';
		surface?: 'base' | 'raised' | 'sunken';
		/**
		 * Frame border style; applies to the stacked layers too. Unset, a neutral card has no
		 * visible frame (shade only, the edge stays transparent) and a toned card is `solid`.
		 * `none` drops the frame box entirely.
		 */
		border?: 'solid' | 'dashed' | 'none';
		tone?: Tone;
		stacked?: boolean;
		stackTone?: Tone;
		stackY?: number;
		stackX?: number;
		title?: string;
		subtitle?: string;
		gap?: string;
		/** `hidden` clips children to the rounded box. */
		overflow?: 'visible' | 'hidden';
		maxWidth?: string;
		onclick?: (e: MouseEvent | KeyboardEvent) => void;
		class?: string;
		style?: string;
		header?: Snippet;
		footer?: Snippet;
		actions?: Snippet;
		children?: Snippet;
	};
	let {
		tap = false,
		interactive = false,
		row = false,
		as = 'div',
		type = 'button',
		padding = 'md',
		surface = 'base',
		border,
		tone = 'neutral',
		stacked = false,
		stackTone = 'neutral',
		stackY = 8,
		stackX = 2,
		title,
		subtitle,
		gap,
		overflow,
		maxWidth,
		onclick,
		onkeydown,
		class: klass = '',
		style = '',
		header,
		footer,
		actions,
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, keyof Own> & Own = $props();
	const t = $derived(canonicalTone(tone));
	const edge = $derived(border ?? (t === 'neutral' ? 'shade' : 'solid'));

	let stackStyle = $derived(
		stacked ? `--stack-y:${stackY}px;--stack-x:${stackX}px;` : ''
	);
	const framed = $derived(!!(header || footer || title));
	const native = $derived(as === 'button' || as === 'a');

	let el = $state<HTMLElement>();
	const lit = $derived(tap || interactive);

	// Works without trackPointer(); both write the same properties.
	$effect(() => {
		const node = el;
		if (!node || !lit) return;
		let frame = 0;
		let x = 0;
		let y = 0;
		const flush = () => {
			frame = 0;
			const r = node.getBoundingClientRect();
			const px = `${x - r.left}px`;
			const py = `${y - r.top}px`;
			if (node.style.getPropertyValue('--pointer-x') !== px) node.style.setProperty('--pointer-x', px);
			if (node.style.getPropertyValue('--pointer-y') !== py) node.style.setProperty('--pointer-y', py);
		};
		const move = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse') return;
			x = e.clientX;
			y = e.clientY;
			if (!frame) frame = requestAnimationFrame(flush);
		};
		const enter = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
			if ((node.parentElement?.closest('[data-fx-card]')?.getAttribute('data-fx-card') ?? 'spotlight') !== 'spotlight') return;
			move(e);
			node.addEventListener('pointermove', move, { passive: true });
		};
		const leave = () => node.removeEventListener('pointermove', move);
		node.addEventListener('pointerenter', enter, { passive: true });
		node.addEventListener('pointerleave', leave, { passive: true });
		return () => {
			leave();
			node.removeEventListener('pointerenter', enter);
			node.removeEventListener('pointerleave', leave);
			if (frame) cancelAnimationFrame(frame);
		};
	});

	const NESTED = 'button,a,input,select,textarea,[role=button],[contenteditable],[contenteditable=true]';
	let nested = $state(false);
	$effect(() => {
		const node = el;
		if (!node || !interactive || native) {
			nested = false;
			return;
		}
		let last = false;
		const check = () => {
			const has = !!node.querySelector(NESTED);
			if (has && !last && import.meta.env.DEV)
				console.warn(
					'[tsumikit] <Card interactive> contains interactive content, so it is not exposed as role=button; give the main action its own button or link',
					node
				);
			nested = last = has;
		};
		check();
		const observer = new MutationObserver(check);
		observer.observe(node, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['href', 'role', 'contenteditable']
		});
		return () => observer.disconnect();
	});
	const buttonLike = $derived(interactive && !native && !nested);
	function fromNested(e: Event): boolean {
		const target = e.target as Element | null;
		const hit = target?.closest?.(NESTED);
		return !!hit && hit !== e.currentTarget;
	}
	function handleClick(e: MouseEvent) {
		if (!onclick) return;
		if (interactive && fromNested(e)) return;
		onclick(e);
	}
	function handleKeydown(e: KeyboardEvent & { currentTarget: EventTarget & HTMLElement }) {
		onkeydown?.(e);
		if (e.defaultPrevented || !buttonLike || !onclick) return;
		if (e.key !== 'Enter' && e.key !== ' ') return;
		if (fromNested(e)) return;
		if (e.key === ' ') e.preventDefault();
		onclick(e);
	}
</script>

<svelte:element
	this={as}
	bind:this={el}
	data-tsu="Card"
	class="card {klass}"
	class:pad-none={padding === 'none'}
	class:pad-sm={padding === 'sm'}
	class:pad-lg={padding === 'lg'}
	class:surface-raised={surface === 'raised'}
	class:surface-sunken={surface === 'sunken'}
	class:border-dashed={edge === 'dashed'}
	class:border-none={edge === 'none'}
	class:border-shade={edge === 'shade'}
	class:card-tap={tap || interactive}
	class:card-row={row}
	class:card-max={maxWidth !== undefined}
	class:card-ok={t === 'ok'}
	class:card-warn={t === 'warn'}
	class:card-danger={t === 'danger'}
	class:card-info={t === 'info'}
	class:card-attention={t === 'attention'}
	class:card-accent={t === 'accent'}
	class:card-stacked={stacked}
	class:stack-ok={stacked && stackTone === 'ok'}
	class:stack-warn={stacked && stackTone === 'warn'}
	class:stack-danger={stacked && stackTone === 'danger'}
	class:stack-info={stacked && stackTone === 'info'}
	class:card-framed={framed}
	class:card-gap={!framed && gap !== undefined}
	style:gap={framed ? undefined : gap}
	style:max-width={maxWidth}
	style:overflow={overflow}
	style={`${stackStyle}${style}`}
	role={buttonLike ? 'button' : undefined}
	tabindex={buttonLike ? 0 : undefined}
	type={as === 'button' ? type : undefined}
	onclick={handleClick}
	onkeydown={handleKeydown}
	{...rest}
>
	{#if framed}
		{#if title}
			<div class="card-head">
				<SectionHeader {title} {subtitle} {actions} level={3} size="md" />
			</div>
		{:else if header}
			<div class="card-head">{@render header()}</div>
		{/if}
		<div class="card-body" class:card-gap={gap !== undefined} style:gap={gap}>{@render children?.()}</div>
		{#if footer}
			<div class="card-foot">{@render footer()}</div>
		{/if}
	{:else}
		{@render children?.()}
	{/if}
	{#if lit && !row}<span class="card-fx" aria-hidden="true"></span>{/if}
</svelte:element>

<style>
	.card {
		min-width: 0;
		background: var(--surface-fill);
		border: var(--edge-width) solid var(--surface-edge);
		border-radius: var(--r-lg);
		box-shadow: var(--surface-shadow);
		padding: var(--sp-4);
	}
	.card-gap {
		display: flex;
		flex-direction: column;
	}
	.card-framed {
		padding: 0;
	}
	.card-head,
	.card-body,
	.card-foot {
		padding: var(--sp-4);
	}
	.card-head {
		border-bottom: var(--edge-width) solid var(--surface-edge);
	}
	.card-foot {
		border-top: var(--edge-width) solid var(--surface-edge);
	}
	/* Theme-aware surface shade, selected by prop so it adapts across themes
	   instead of being overridden with app-level :global hacks. `base` is the
	   default (.card already paints --bg-elevated). */
	.surface-raised {
		background: var(--surface);
	}
	.surface-sunken {
		background: var(--surface-fill-2);
	}
	.border-dashed {
		border-style: dashed;
	}
	.border-none {
		border-style: none;
	}
	.border-shade {
		border-color: transparent;
	}
	.pad-none {
		padding: 0;
	}
	.pad-sm {
		padding: var(--sp-2);
	}
	.pad-lg {
		padding: var(--sp-6);
	}
	.card-framed.pad-none,
	.card-framed.pad-sm,
	.card-framed.pad-lg {
		padding: 0;
	}
	.pad-none > .card-head,
	.pad-none > .card-body,
	.pad-none > .card-foot {
		padding: 0;
	}
	.pad-sm > .card-head,
	.pad-sm > .card-body,
	.pad-sm > .card-foot {
		padding: var(--sp-2);
	}
	.pad-lg > .card-head,
	.pad-lg > .card-body,
	.pad-lg > .card-foot {
		padding: var(--sp-6);
	}
	.card-tap {
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			translate var(--dur-fast) var(--ease-out),
			scale var(--dur-fast) var(--ease-out);
	}
	.card-tap:active {
		background: var(--surface-fill-2);
		transition-duration: var(--dur-press);
	}
	.card-tap:active:not(.card-row, :has(:is(button, a, input, select, textarea, [role='button'], [contenteditable]):active)) {
		scale: var(--press-scale-lg);
	}
	@media (hover: hover) and (pointer: fine) {
		.card-tap:hover {
			border-color: var(--surface-edge-strong);
			translate: 0 calc(-1 * var(--hover-lift));
			box-shadow: var(--surface-shadow-hover);
			--card-glow: 100%;
		}
	}
	.card-tap:focus-visible {
		--card-glow: 100%;
	}

	/* Hover light for tappable cards: a wash on the surface plus a ring on the edge. */
	.card-tap {
		position: relative;
	}
	.card-fx {
		position: absolute;
		inset: calc(-1 * var(--edge-width));
		padding: 1.5px;
		border-radius: inherit;
		pointer-events: none;
		opacity: 0;
		mask:
			linear-gradient(var(--text), var(--text)) content-box exclude,
			linear-gradient(var(--text), var(--text));
		transition:
			opacity var(--dur-exit) ease,
			--card-orbit var(--dur-instant) var(--ease-out);
	}
	@media (hover: hover) and (pointer: fine) {
		.card-tap:hover > .card-fx {
			opacity: 1;
			--card-orbit: 360deg;
			transition-duration: var(--dur-fast), var(--dur-instant);
		}
	}
	.card-tap:focus-visible > .card-fx {
		opacity: 1;
		--card-orbit: 360deg;
		transition-duration: var(--dur-fast), var(--dur-instant);
	}
	.card-tap:not(:global([data-fx-card='none']) *),
	:global(:is([data-fx-card='spotlight'], [data-fx-card='orbit'])) .card-tap:not(:global(:is([data-fx-card='spotlight'], [data-fx-card='orbit']) [data-fx-card='none']) *) {
		transition:
			border-color var(--dur-fast) var(--ease),
			background var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			translate var(--dur-fast) var(--ease-out),
			scale var(--dur-fast) var(--ease-out),
			--card-glow var(--dur-exit) ease;
		@media (hover: hover) and (pointer: fine) {
			&:hover {
				transition:
					border-color var(--dur-fast) var(--ease),
					background var(--dur-fast) var(--ease),
					box-shadow var(--dur-fast) var(--ease),
					translate var(--dur-fast) var(--ease-out),
					scale var(--dur-fast) var(--ease-out),
					--card-glow var(--dur-fast) ease;
			}
		}
		&:focus-visible {
			transition:
				border-color var(--dur-fast) var(--ease),
				background var(--dur-fast) var(--ease),
				box-shadow var(--dur-fast) var(--ease),
				translate var(--dur-fast) var(--ease-out),
				scale var(--dur-fast) var(--ease-out),
				--card-glow var(--dur-fast) ease;
		}
	}

	/* Spotlight: a soft light follows the pointer and lights the nearest edge. */
	.card-tap:not(:global([data-fx-card]:not([data-fx-card='spotlight'])) *),
	:global([data-fx-card='spotlight']) .card-tap:not(:global([data-fx-card='spotlight'] [data-fx-card]:not([data-fx-card='spotlight'])) *) {
		background-image: radial-gradient(
			circle 11rem at var(--pointer-x, 50%) var(--pointer-y, 33%),
			color-mix(in srgb, var(--accent) calc(var(--card-glow) * 0.2), transparent),
			transparent 70%
		);
		& .card-fx {
			background: radial-gradient(
				circle 7rem at calc(var(--pointer-x, 50%) + var(--edge-width)) calc(var(--pointer-y, 33%) + var(--edge-width)),
				var(--accent) 15%,
				transparent
			);
		}
	}

	/* Border orbit: on hover-enter a comet makes exactly one revolution of the edge, then rests. */
	:global([data-fx-card='orbit']) .card-tap:not(:global([data-fx-card='orbit'] [data-fx-card]:not([data-fx-card='orbit'])) *) {
		background-image: linear-gradient(
			160deg,
			color-mix(in srgb, var(--accent) calc(var(--card-glow) * 0.09), transparent),
			transparent 55%
		);
		@media (hover: hover) and (pointer: fine) {
			&:hover > .card-fx {
				transition-duration: var(--dur-fast), calc(var(--dur-slow) * 4);
			}
		}
		&:focus-visible > .card-fx {
			transition-duration: var(--dur-fast), calc(var(--dur-slow) * 4);
		}
		& .card-fx {
			background:
				conic-gradient(
					from var(--card-orbit),
					transparent 0 62%,
					color-mix(in srgb, var(--accent) 40%, transparent) 80%,
					var(--accent) 92%,
					color-mix(in srgb, var(--text) 85%, var(--accent)) 96%,
					transparent 100%
				),
				linear-gradient(color-mix(in srgb, var(--accent) 22%, transparent), color-mix(in srgb, var(--accent) 22%, transparent));
		}
	}
	@property --card-glow {
		syntax: '<percentage>';
		inherits: false;
		initial-value: 0%;
	}
	@property --card-orbit {
		syntax: '<angle>';
		inherits: false;
		initial-value: 0deg;
	}
	.card-max {
		width: 100%;
	}
	.card.card-row {
		border-radius: 0;
		box-shadow: none;
		translate: none;
		scale: none;
	}

	.card-ok {
		border-color: color-mix(in srgb, var(--ok) 55%, var(--surface-edge));
		background: color-mix(in srgb, var(--ok) 8%, var(--surface-fill));
	}
	.card-warn {
		border-color: color-mix(in srgb, var(--warn) 55%, var(--surface-edge));
		background: color-mix(in srgb, var(--warn) 8%, var(--surface-fill));
	}
	.card-danger {
		border-color: color-mix(in srgb, var(--danger) 55%, var(--surface-edge));
		background: color-mix(in srgb, var(--danger) 8%, var(--surface-fill));
	}
	.card-info {
		border-color: color-mix(in srgb, var(--info) 55%, var(--surface-edge));
		background: color-mix(in srgb, var(--info) 8%, var(--surface-fill));
	}
	.card-accent {
		border-color: color-mix(in srgb, var(--accent) 55%, var(--surface-edge));
		background: color-mix(in srgb, var(--accent) 8%, var(--surface-fill));
	}
	.card-attention {
		border-color: color-mix(in srgb, var(--attention-bar) 55%, var(--surface-edge));
		background: color-mix(in srgb, var(--attention-bar) 8%, var(--surface-fill));
	}
	.card.card-attention {
		background: var(--attention-bg);
		box-shadow: inset 3px 0 0 var(--attention-bar);
	}

	/* Stacked effect — two back layers peeking out bottom-right. The front
	   surface keeps its own background so the layers only show at the edges. */
	.card-stacked {
		position: relative;
		/* Reserve room for the two peeking layers so they aren't clipped. */
		margin-right: calc(var(--stack-x) * 2);
		margin-bottom: calc(var(--stack-y) * 2);
	}
	.card-stacked::before,
	.card-stacked::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		/* Opaque fill so each layer fully hides the one behind it — only the
		   bottom-right peek (and its single border line) stays visible. */
		background: var(--surface-fill-2);
		border: var(--edge-width) solid var(--surface-edge);
	}
	.card-stacked.border-dashed::before,
	.card-stacked.border-dashed::after {
		border-style: dashed;
	}
	.card-stacked.border-none::before,
	.card-stacked.border-none::after {
		border-style: none;
	}
	.card-stacked.border-shade:not(.stack-ok, .stack-warn, .stack-danger, .stack-info)::before,
	.card-stacked.border-shade:not(.stack-ok, .stack-warn, .stack-danger, .stack-info)::after {
		border-color: transparent;
	}
	/* Nearest back layer — sits just under the front surface. */
	.card-stacked::before {
		z-index: -1;
		transform: translate(var(--stack-x), var(--stack-y));
	}
	/* Furthest back layer — behind the nearest one. */
	.card-stacked::after {
		z-index: -2;
		transform: translate(
			calc(var(--stack-x) * 2),
			calc(var(--stack-y) * 2)
		);
	}

	.stack-ok::before,
	.stack-ok::after {
		border-color: color-mix(in srgb, var(--ok) 45%, transparent);
		background: color-mix(in srgb, var(--ok) 12%, var(--bg-elevated));
	}
	.stack-warn::before,
	.stack-warn::after {
		border-color: color-mix(in srgb, var(--warn) 45%, transparent);
		background: color-mix(in srgb, var(--warn) 12%, var(--bg-elevated));
	}
	.stack-danger::before,
	.stack-danger::after {
		border-color: color-mix(in srgb, var(--danger) 45%, transparent);
		background: color-mix(in srgb, var(--danger) 12%, var(--bg-elevated));
	}
	.stack-info::before,
	.stack-info::after {
		border-color: color-mix(in srgb, var(--info) 45%, transparent);
		background: color-mix(in srgb, var(--info) 12%, var(--bg-elevated));
	}
</style>
