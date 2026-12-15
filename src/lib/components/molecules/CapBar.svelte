<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import type { Snippet } from 'svelte';
	import {
		capFromPointer,
		capKeyStep,
		capPercent,
		capTone,
		clampCap,
		isStacked,
		markerPercent,
		resolveCap,
		snapCap
	} from '#lib/cap-bar.js';
	import { browser } from '#lib/env.js';

	let {
		value = 0,
		cap = $bindable(100),
		min = 0,
		max = 100,
		step = 5,
		warnAt = 75,
		size = 'md',
		layout = 'row',
		stackBelow,
		marker,
		markerLabel,
		markerTone = 'neutral',
		uncappedLabel = kitLabel('noCap'),
		clearAtMax = false,
		capLabel,
		capValueText,
		label,
		labelWidth = '96px',
		readout,
		readoutWidth = 'auto',
		hint,
		caption,
		tooltip,
		readonly = false,
		oninput,
		onchange,
		class: klass = '',
		style: styleProp = ''
	}: {
		/** Consumption, in percent of `max`. */
		value?: number;
		/** Cap position; bindable, moved by drag/keyboard. `null` is uncapped. */
		cap?: number | null;
		min?: number;
		max?: number;
		/** Snap increment for drag and keyboard. */
		step?: number;
		/** Consumption at which the fill turns `--warn`. */
		warnAt?: number;
		size?: 'md' | 'lg';
		/** `'stacked'` puts label + readout on a line above a full-width track. */
		layout?: 'row' | 'stacked';
		/** Own-width threshold (px/em/rem) below which `layout` becomes `'stacked'`. */
		stackBelow?: string;
		/** Reference position on the track, in the same units as `value`. */
		marker?: number | null;
		markerLabel?: string;
		markerTone?: 'neutral' | 'ok' | 'warn' | 'danger';
		/** Spoken and readout text for `cap === null`. */
		uncappedLabel?: string;
		/** Moving the cap to `max` yields `null` instead of `max`. */
		clearAtMax?: boolean;
		/** Accessible name of the cap handle. Defaults to `${label} cap`. */
		capLabel?: string;
		/** Spoken value of the cap handle. Defaults to `cap ${cap}%`. */
		capValueText?: string | ((cap: number | null) => string);
		label?: string | Snippet;
		labelWidth?: string;
		/** Overrides the default `{value}% · {hint}` readout. */
		readout?: string | Snippet;
		readoutWidth?: string;
		hint?: string;
		caption?: Snippet;
		/** Track tooltip; defaults to "cap N% — drag the bar". */
		tooltip?: string;
		readonly?: boolean;
		/** Fires live while dragging or stepping. */
		oninput?: (cap: number | null) => void;
		/** Fires once the cap is committed (pointer release / key-up). */
		onchange?: (cap: number | null) => void;
		class?: string;
		style?: string;
	} = $props();

	const uncapped = $derived(cap === null);
	const range = $derived(max - min || 1);
	const pct = $derived(clampCap(((value - min) / range) * 100, 0, 100));
	const capPct = $derived(capPercent(cap, min, max));
	const markerPct = $derived(markerPercent(marker, min, max));
	const tone = $derived(capTone(value, cap, warnAt));
	const readoutText = $derived(hint ? `${value}% · ${hint}` : `${value}%`);
	const capText = $derived(uncapped ? uncappedLabel : `cap ${cap}%`);
	const tip = $derived(tooltip ?? `${capText} — drag the bar`);
	const readoutTitle = $derived(readout === undefined ? readoutText : typeof readout === 'string' ? readout : undefined);
	const ariaLabel = $derived(capLabel ?? (typeof label === 'string' ? `${label} cap` : 'cap'));
	const ariaValueText = $derived(
		capValueText === undefined ? capText : typeof capValueText === 'string' ? capValueText : capValueText(cap)
	);

	const uid = $props.id();
	const markerId = $derived(markerLabel ? `${uid}-marker` : undefined);

	let root = $state<HTMLElement | null>(null);
	let trackEl = $state<HTMLDivElement | null>(null);
	let width = $state(0);
	let limit = $state(0);
	let dragging = $state(false);
	let keying = $state(false);
	let committed: number | null = null;

	const stacked = $derived(isStacked(layout, width, limit));

	function toPx(length: string, el: HTMLElement): number {
		const n = Number.parseFloat(length);
		const fontSize = (node: Element) => Number.parseFloat(getComputedStyle(node).fontSize);
		if (length.endsWith('rem')) return n * fontSize(document.documentElement);
		if (length.endsWith('em')) return n * fontSize(el);
		return n;
	}

	$effect(() => {
		if (!browser || !root || !stackBelow) return;
		const el = root;
		limit = toPx(stackBelow, el);
		const observer = new ResizeObserver(([entry]) => {
			width = entry.contentRect.width;
		});
		observer.observe(el);
		return () => observer.disconnect();
	});

	function setCap(next: number) {
		const resolved = resolveCap(next, clearAtMax, max);
		if (resolved === cap) return;
		cap = resolved;
		oninput?.(cap);
	}
	function commit() {
		if (cap === committed) return;
		committed = cap;
		onchange?.(cap);
	}

	function pointerDown(e: PointerEvent) {
		if (readonly || !trackEl || e.button !== 0) return;
		e.preventDefault();
		dragging = true;
		committed = cap;
		trackEl.setPointerCapture(e.pointerId);
		setCap(capFromPointer(e.clientX, trackEl.getBoundingClientRect(), step, min, max));
		trackEl.querySelector<HTMLElement>('.handle')?.focus();
	}
	function pointerMove(e: PointerEvent) {
		if (!dragging || !trackEl) return;
		setCap(capFromPointer(e.clientX, trackEl.getBoundingClientRect(), step, min, max));
	}
	function pointerUp() {
		if (!dragging) return;
		dragging = false;
		commit();
	}
	function keyDown(e: KeyboardEvent) {
		if (readonly) return;
		const next = capKeyStep(e.key, e.shiftKey, snapCap(cap ?? max, step, min, max), step, min, max);
		if (next === null) return;
		e.preventDefault();
		if (!keying) committed = cap;
		keying = true;
		setCap(next);
	}
	function keyUp(e: KeyboardEvent) {
		if (readonly || capKeyStep(e.key, e.shiftKey, cap ?? max, step, min, max) === null) return;
		commit();
	}
</script>

<div
	data-tsu="CapBar"
	bind:this={root}
	class="cap-bar size-{size} tone-{tone} {klass}"
	class:readonly
	class:dragging
	class:keying
	class:stacked
	class:uncapped
	style={(stacked ? '' : `grid-template-columns: ${labelWidth} 1fr ${readoutWidth}; `) + styleProp || undefined}
>
	{#if label}
		<div class="label">
			{#if typeof label === 'string'}{label}{:else}{@render label()}{/if}
		</div>
	{/if}
	<div
		class="track"
		role="presentation"
		bind:this={trackEl}
		style:--cap="{capPct}%"
		title={tip}
		onpointerdown={pointerDown}
		onpointermove={pointerMove}
		onpointerup={pointerUp}
		onpointercancel={pointerUp}
	>
		<div class="fill-clip"><div class="fill" style:translate="calc({pct}% - 100%) 0"></div></div>
		{#if markerPct !== null}
			<div class="marker marker-{markerTone}" style:left="{markerPct}%" title={markerLabel} aria-hidden="true"></div>
			{#if markerLabel}
				<span class="sr-only" id={markerId}>{markerLabel}</span>
			{/if}
		{/if}
		<div
			class="handle"
			style:left="{capPct}%"
			role="slider"
			tabindex={readonly ? -1 : 0}
			aria-label={ariaLabel}
			aria-valuemin={min}
			aria-valuemax={max}
			aria-valuenow={cap ?? max}
			aria-valuetext={ariaValueText}
			aria-describedby={markerId}
			aria-disabled={readonly ? 'true' : undefined}
			onkeydown={keyDown}
			onkeyup={keyUp}
			onblur={() => (keying = false)}
		></div>
		<div
			class="bubble"
			style:left="clamp(0%, {capPct}%, 100%)"
			style:translate="calc(-1 * clamp(0%, {capPct}%, 100%)) 0"
			aria-hidden="true"
		>{capText}</div>
	</div>
	<div class="readout" title={readoutTitle}>
		{#if readout === undefined}{readoutText}{:else if typeof readout === 'string'}{readout}{:else}{@render readout()}{/if}
	</div>
	{#if caption}
		<div class="caption">{@render caption()}</div>
	{/if}
</div>

<style>
	.cap-bar {
		display: grid;
		align-items: center;
		column-gap: var(--sp-3);
		row-gap: var(--sp-1);
		width: 100%;
		font-size: var(--fs-sm);
	}
	.label {
		color: var(--text-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.cap-bar:not(:has(.label)) .track {
		grid-column: 1 / 3;
	}
	.track {
		position: relative;
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--ok-tint-strong);
		cursor: ew-resize;
		touch-action: none;
		user-select: none;
	}
	.size-lg .track {
		height: 10px;
	}
	.tone-warn .track {
		background: var(--warn-tint-strong);
	}
	.tone-danger .track {
		background: var(--danger-tint-strong);
	}
	.track::after {
		content: '';
		position: absolute;
		inset: 0 0 0 var(--cap);
		border-radius: 0 var(--r-pill) var(--r-pill) 0;
		box-sizing: border-box;
		background: var(--bg);
		border: var(--edge-width) solid var(--track-edge);
		pointer-events: none;
	}
	.fill-clip {
		position: absolute;
		inset: 0;
		border-radius: var(--r-pill);
		overflow: hidden;
		z-index: 1;
	}
	.fill {
		position: absolute;
		inset: 0;
		border-radius: var(--r-pill);
		background: var(--ok);
		transition: translate var(--dur-base) var(--ease-out);
	}
	.tone-warn .fill {
		background: var(--warn);
	}
	.tone-danger .fill {
		background: var(--danger);
	}
	.uncapped .track::after {
		display: none;
	}
	.marker {
		position: absolute;
		top: 50%;
		width: 2px;
		height: 12px;
		transform: translate(-50%, -50%);
		border-radius: var(--r-xs);
		background: var(--text-muted);
		pointer-events: none;
		z-index: 2;
	}
	.size-lg .marker {
		height: 16px;
	}
	.marker-ok {
		background: var(--ok);
	}
	.marker-warn {
		background: var(--warn);
	}
	.marker-danger {
		background: var(--danger);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}
	.handle {
		position: absolute;
		top: 50%;
		box-sizing: content-box;
		width: 3px;
		height: 16px;
		transform: translate(-50%, -50%);
		border: 2px solid var(--surface);
		border-radius: var(--r-sm);
		background: var(--text) padding-box;
		cursor: ew-resize;
		z-index: 2;
	}
	.handle::before {
		content: '';
		position: absolute;
		inset-inline: min(0px, calc((100% - var(--hit-target)) / 2));
		inset-block: var(--hit-slab-block);
	}
	.uncapped .handle {
		opacity: 0.4;
	}
	.handle:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	.bubble {
		position: absolute;
		bottom: calc(100% + var(--sp-2));
		padding: var(--sp-px) var(--sp-1);
		border: var(--edge-width) solid var(--raised-edge);
		border-radius: var(--r-sm);
		background: var(--bg-elevated-2);
		box-shadow: var(--shadow-sm);
		color: var(--text);
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity var(--dur-exit) var(--ease),
			visibility var(--dur-exit);
		z-index: 3;
	}
	.dragging .bubble,
	.keying .bubble {
		opacity: 1;
		visibility: visible;
		transition-duration: var(--dur-fast);
	}
	.readonly .track,
	.readonly .handle {
		cursor: default;
	}
	.readonly .track {
		pointer-events: none;
	}
	.readonly .handle {
		pointer-events: auto;
		opacity: 0.6;
	}
	.readout {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		text-align: right;
		font-variant-numeric: tabular-nums;
		color: var(--text-muted);
		white-space: nowrap;
	}
	.caption {
		grid-column: 2 / 3;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.cap-bar:not(:has(.label)) .caption {
		grid-column: 1 / 3;
	}
	.cap-bar.stacked {
		grid-template-columns: 1fr auto;
	}
	.cap-bar.stacked .label {
		grid-area: 1 / 1;
	}
	.cap-bar.stacked .readout {
		grid-area: 1 / 2;
	}
	.cap-bar.stacked .track {
		grid-area: 2 / 1 / 3 / -1;
	}
	.cap-bar.stacked .caption {
		grid-column: 1 / -1;
	}
</style>
