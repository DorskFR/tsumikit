<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import { canonicalTone, type Tone } from '#lib/tone.js';
	// Accessible dialog / bottom-sheet built on the native <dialog> element, so
	// the platform gives us the hard parts for free: top-layer rendering above
	// everything (no z-index races), a real focus trap, inert background, initial
	// focus, focus restoration to the trigger, Escape-to-close and a styleable
	// ::backdrop. We only add: open-on-mount (or `open`-driven), click-outside,
	// tone/busy chrome, and optional desktop resize (width persisted under
	// `resizeKey`).
	import type { Snippet } from 'svelte';
	import { browser } from '#lib/env.js';
	import { readStorage, writeStorage } from '#lib/stores/storage.js';
	import { playSound } from '#lib/sound.js';
	import { pinScroll, showModalUnscrolled } from '#lib/dialog.js';
	import Icon, { type IconName } from '#lib/components/atoms/Icon.svelte';
	import Spinner from '#lib/components/atoms/Spinner.svelte';
	import IconButton from '#lib/components/molecules/IconButton.svelte';

	const TONE_ICON: Record<Exclude<Tone, 'neutral' | 'success'>, IconName> = {
		danger: 'warning',
		warn: 'warning',
		info: 'info',
		ok: 'check',
		accent: 'info'
	};

	let {
		title,
		open = $bindable(),
		onclose,
		body,
		footer,
		footerFill = false,
		size = 'md',
		tone = 'neutral',
		busy = false,
		resizeKey,
		class: klass = '',
		style: styleProp = '',
		bodyClass = '',
		maxHeight,
		sound = true,
	}: {
		title: string;
		/** Controlled visibility. When provided the `<dialog>` stays mounted and
		 *  `showModal()`/`close()` follow the value; closing sets it back to false.
		 *  Omit to open on mount (mount/unmount the component to show/hide). */
		open?: boolean;
		onclose?: () => void;
		body: Snippet;
		footer?: Snippet;
		/** Let the footer's content own the full width instead of hugging the
		 *  right edge — for a footer that is one layout wrapper (an AutoGrid of
		 *  actions, say) rather than a short row of buttons. */
		footerFill?: boolean;
		/** Title glyph + 3px top border in the semantic colour. */
		tone?: Tone;
		/** Work in flight: body is inert, a spinner sits by the title and Escape,
		 *  backdrop and the close button stop closing until it clears. A close
		 *  the browser forces (repeated Escape, Android back) still closes and
		 *  calls `onclose`. */
		busy?: boolean;
		/** Desktop width preset (sm 24rem / md 34rem / lg 48rem / xl 72rem). A
		 *  `resizeKey` drag still overrides it. */
		size?: 'sm' | 'md' | 'lg' | 'xl';
		/** When set, the sheet is horizontally resizable on desktop and the chosen
		 *  width persists under this localStorage key. */
		resizeKey?: string;
		class?: string;
		style?: string;
		/** Class on the inner sheet (the visible panel). */
		bodyClass?: string;
		/** Cap the sheet height; the body scrolls inside it. */
		maxHeight?: string;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
	} = $props();
	const t = $derived(canonicalTone(tone));
	const toneColor = $derived(t === 'neutral' ? undefined : `var(--${t})`);

	const titleId = `modal-title-${Math.random().toString(36).slice(2, 8)}`;

	const MIN_W = 544; // 34rem at 16px base
	const MAX_W = 1680;

	function loadWidth(): number | null {
		if (!browser || !resizeKey) return null;
		const n = Number(readStorage(resizeKey));
		return Number.isFinite(n) && n >= MIN_W ? Math.min(n, MAX_W) : null;
	}
	let width = $state<number | null>(loadWidth());
	let dialogEl = $state<HTMLDialogElement | null>(null);

	const controlled = $derived(open !== undefined);

	// Open as a modal (top layer + trap + inert background + focus mgmt). The
	// native element restores focus to the trigger automatically on close.
	// Mounting (or mounting with `open` already true) is a sync, not a
	// transition, so it stays silent.
	let synced = false;
	$effect(() => {
		if (!dialogEl) return;
		if (!controlled) {
			showModalUnscrolled(dialogEl);
			return;
		}
		if (open && !dialogEl.open) {
			showModalUnscrolled(dialogEl);
			if (synced) playSound('open', sound);
		} else if (!open && dialogEl.open) dialogEl.close();
		synced = true;
	});

	let dismissed = false;
	function requestClose() {
		if (busy) return;
		if (controlled) open = false;
		else {
			dismissed = true;
			playSound('close', sound);
		}
		onclose?.();
	}

	function onDialogClose() {
		const forced = controlled ? open : !dismissed;
		dismissed = false;
		if (controlled) open = false;
		if (controlled || forced) playSound('close', sound);
		if (forced) onclose?.();
	}

	// Click outside: <dialog fills the viewport; clicks on its padding-free self
	// (not the inner .sheet) are backdrop clicks. A drag that starts in the sheet
	// and ends on the backdrop also fires click on the dialog, so the press must
	// have landed on the backdrop too.
	let pressOnBackdrop = false;
	function onDialogPointerDown(e: PointerEvent) {
		pressOnBackdrop = e.target === dialogEl;
	}
	function onDialogClick(e: MouseEvent) {
		const outside = pressOnBackdrop && e.target === dialogEl;
		pressOnBackdrop = false;
		if (outside) requestClose();
	}

	// --- resize ---
	let resizing = $state(false);
	let startX = 0;
	let startW = 0;
	function startResize(e: PointerEvent) {
		resizing = true;
		startX = e.clientX;
		startW = (e.currentTarget as HTMLElement).closest('.sheet')!.getBoundingClientRect().width;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		e.preventDefault();
	}
	// Coalesce pointermoves to one width update per frame. Pointer events fire
	// faster than the display refresh, and each width change reflows the sheet +
	// repaints its shadow — writing once per rAF caps that to the frame rate.
	let rafId = 0;
	let lastX = 0;
	function onResize(e: PointerEvent) {
		if (!resizing) return;
		lastX = e.clientX;
		if (rafId) return;
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			const next = startW + (lastX - startX) * 2; // centered: edge tracks cursor
			width = Math.round(Math.max(MIN_W, Math.min(next, MAX_W, window.innerWidth - 32)));
		});
	}
	function endResize(e: PointerEvent) {
		if (!resizing) return;
		resizing = false;
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		try {
			(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
		} catch {
			/* already released */
		}
		if (browser && resizeKey && width != null) writeStorage(resizeKey, String(width));
	}
</script>

<dialog
	bind:this={dialogEl}
	data-tsu="Modal"
	class="modal {klass}"
	class:resizing
	aria-labelledby={titleId}
	aria-busy={busy || undefined}
	data-tone={t === 'neutral' ? undefined : t}
	style={styleProp || undefined}
	oncancel={(e) => {
		e.preventDefault(); /* keep parent the source of truth for open state */
		requestClose();
	}}
	onclose={onDialogClose}
	onscroll={(e) => pinScroll(e.currentTarget)}
	onpointerdown={onDialogPointerDown}
	onclick={onDialogClick}
>
	<div
		class="sheet {bodyClass}"
		style:max-height={maxHeight}
		style:width={width != null ? `${width}px` : undefined}
		style:max-width={width != null ? `min(${width}px, calc(100vw - 2rem))` : undefined}
		style:border-top-color={toneColor}
		class:sheet-sm={size === 'sm'}
		class:sheet-lg={size === 'lg'}
		class:sheet-xl={size === 'xl'}
		class:sheet-toned={t !== 'neutral'}
	>
		<div class="sheet-head">
			{#if t !== 'neutral'}
				<span class="sheet-tone-icon" style:color={toneColor}><Icon name={TONE_ICON[t]} /></span>
			{/if}
			<span id={titleId} class="sheet-title truncate">{title}</span>
			{#if busy}<Spinner label={kitLabel('working')} />{/if}
			<div class="spacer"></div>
			<IconButton icon="x" label={kitLabel('closeDialog')} disabled={busy} onclick={requestClose} />
		</div>
		<div class="sheet-body" inert={busy}>
			{@render body()}
		</div>
		{#if footer}
			<div class="sheet-foot" class:foot-fill={footerFill}>{@render footer()}</div>
		{/if}
		{#if resizeKey}
			<div
				class="sheet-resize"
				role="separator"
				aria-label={kitLabel('resizeDialog')}
				aria-orientation="vertical"
				onpointerdown={startResize}
				onpointermove={onResize}
				onpointerup={endResize}
				onpointercancel={endResize}
			></div>
		{/if}
	</div>
</dialog>

<style>
	/* Reset the UA dialog box: we own the surface via the inner .sheet. The
	   dialog itself is just the centering/backdrop layer. It must never scroll
	   (see showModalUnscrolled). `overflow: hidden` keeps it a scroll container so
	   `overscroll-behavior` stops chaining to the page. */
	.modal {
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		overflow: hidden;
		overscroll-behavior: contain;
		max-width: 100vw;
		max-height: 100dvh;
		width: 100%;
		height: 100%;
		color: var(--text);
		/* center on desktop; the sheet anchors to the bottom on mobile */
		display: flex;
		align-items: flex-end;
		justify-content: center;
		/* Exits run natively on close(): the box leaves the top layer once the sheet is gone. */
		transition:
			display var(--dur-exit-slow) allow-discrete,
			overlay var(--dur-exit-slow) allow-discrete;
	}
	.modal:not([open]) {
		display: none;
	}
	.modal::backdrop {
		overflow: hidden;
		overscroll-behavior: contain;
		background: var(--scrim);
		opacity: 0;
		transition:
			opacity var(--dur-exit) var(--ease-out),
			display var(--dur-exit) allow-discrete,
			overlay var(--dur-exit) allow-discrete;
	}
	.modal[open]::backdrop {
		opacity: 1;
		transition-duration: var(--dur-base);
	}
	@starting-style {
		.modal[open]::backdrop {
			opacity: 0;
		}
	}
	@media (min-width: 40rem) {
		.modal {
			align-items: center;
			padding: var(--sp-6);
		}
	}

	.sheet {
		position: relative;
		width: 100%;
		max-width: 34rem;
		max-height: calc(100dvh - var(--safe-top) - var(--sp-6));
		display: flex;
		flex-direction: column;
		background: var(--overlay-fill);
		border: var(--edge-width) solid var(--overlay-edge);
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		box-shadow: var(--overlay-shadow);
		padding-bottom: var(--safe-bottom);
		/* Bottom sheet: slides up on enter, down on exit. */
		opacity: 0;
		translate: 0 100%;
		transition:
			opacity var(--dur-exit-slow) var(--ease-out),
			translate var(--dur-exit-slow) var(--ease-drawer);
	}
	.modal[open] .sheet {
		opacity: 1;
		translate: 0;
		transition-duration: var(--dur-sheet);
	}
	@starting-style {
		.modal[open] .sheet {
			opacity: 0;
			translate: 0 100%;
		}
	}
	@media (max-width: 39.999rem) {
		.sheet {
			width: 100% !important;
			max-width: 34rem !important;
		}
	}
	@media (min-width: 40rem) {
		.sheet {
			border-radius: var(--r-lg);
			padding-bottom: 0;
			width: 34rem;
			max-width: min(34rem, calc(100vw - 2rem));
			/* Centred dialog: scales from the middle instead of sliding. */
			translate: 0;
			scale: var(--enter-scale);
			transition:
				opacity var(--dur-exit) var(--ease-out),
				scale var(--dur-exit) var(--ease-out);
		}
		.modal[open] .sheet {
			scale: 1;
			transition-duration: var(--dur-slow);
		}
		@starting-style {
			.modal[open] .sheet {
				translate: 0;
				scale: var(--enter-scale);
			}
		}
		.sheet-sm {
			width: 24rem;
			max-width: min(24rem, calc(100vw - 2rem));
		}
		.sheet-lg {
			width: 48rem;
			max-width: min(48rem, calc(100vw - 2rem));
		}
		.sheet-xl {
			width: 72rem;
			max-width: min(72rem, calc(100vw - 2rem));
		}
	}
	.modal.resizing .sheet {
		user-select: none;
		/* Make per-frame width changes cheap to paint: hint the animated property,
		   isolate layout/paint to the sheet, and drop the heavy blurred shadow
		   (40px blur) for a light one while dragging. */
		will-change: width;
		contain: layout paint;
		box-shadow: var(--shadow-sm);
	}

	.sheet-head {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-4);
		border-bottom: var(--edge-width) solid var(--surface-edge);
	}
	.sheet-toned {
		border-top-width: 3px;
	}
	.sheet-tone-icon {
		display: inline-flex;
		flex: none;
		font-size: var(--icon-lg);
	}
	.sheet-title {
		font-size: var(--fs-lg);
		font-weight: var(--fw-semibold);
	}
	.sheet-body {
		padding: var(--sp-4);
		overflow-y: auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
	}
	.sheet-foot {
		display: flex;
		justify-content: flex-end;
		gap: var(--sp-2);
		padding: var(--sp-4);
		border-top: var(--edge-width) solid var(--surface-edge);
	}
	/* Opt-in: a flex item is shrink-to-fit, so a layout wrapper handed to the
	   footer would size to its content and hug the right edge instead of
	   spanning the sheet. */
	.sheet-foot.foot-fill > :global(*) {
		flex: 1;
	}

	.sheet-resize {
		display: none;
	}
	@media (min-width: 40rem) {
		.sheet-resize {
			display: block;
			position: absolute;
			top: 0;
			bottom: 0;
			right: 0;
			width: var(--sp-3);
			margin-right: calc(-1 * var(--sp-1-5));
			cursor: ew-resize;
			touch-action: none;
			z-index: 2;
		}
		/* Full-height edge line that lights up on hover, so the affordance is
		   findable without knowing it exists. */
		.sheet-resize::before {
			content: '';
			position: absolute;
			inset-block: 0;
			inset-inline: 0;
			margin-inline: auto;
			width: 2px;
			border-radius: var(--r-pill);
			background: transparent;
			transition: background-color var(--dur-fast) var(--ease);
		}
		.sheet-resize::after {
			content: '';
			position: absolute;
			inset-block: 0;
			inset-inline: 0;
			margin: auto;
			width: 4px;
			height: 44px;
			border-radius: var(--r-pill);
			background: var(--border-strong);
			transition: background-color var(--dur-fast) var(--ease);
		}
		.modal.resizing .sheet-resize::before {
			background: var(--accent-line);
		}
		.modal.resizing .sheet-resize::after {
			background: var(--accent);
		}
	}
	@media (min-width: 40rem) and (hover: hover) and (pointer: fine) {
		.sheet-resize:hover::before {
			background: var(--accent-line);
		}
		.sheet-resize:hover::after {
			background: var(--accent);
		}
	}
</style>
