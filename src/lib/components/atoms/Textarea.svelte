<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import type { ControlSize } from '#lib/size.js';
	// Multi-line text input primitive. Owns its styling from theme tokens;
	// supports `bind:value` and passes through every native <textarea> attribute
	// and event (Svelte 5 events are props, so `...rest` forwards them). `mono`
	// switches to the monospace family. `autoresize` opts into the grow-with-
	// content action without the call-site wiring `use:` itself. `bind:el`
	// exposes the underlying element for focus/measure.
	//
	// `resize` replaces the native (un-themeable) resize grip with our own drag
	// handle on the top or bottom edge, styled like the Modal/AppShell grips: a
	// centered pill that's a thicker portion of the border.
	//
	// With `autoresize`, the handle (either edge) sets a manual *floor*
	// (min-height) rather than a fixed height: the textarea still grows with
	// content, but dragging reserves extra space. `rows` is the initial floor.
	//
	// `onsubmit` fires with the value on Enter (`submitOn="enter"`, Shift+Enter
	// still inserts a newline) or Ctrl/Meta+Enter (`submitOn="mod-enter"`, the
	// default whenever `onsubmit` is given).
	//
	// `segments` opts into a mirror overlay: a layer behind the (text-transparent)
	// textarea that renders the value split into spans, so tagged spans can show
	// masked while the user types. The native control keeps caret, selection, IME,
	// undo, autoresize and scrolling; the overlay shares its box, font and
	// wrapping rules and follows its scroll offset. The raw value stays what
	// assistive tech reads and what the form submits.
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import { autoresize as autoresizeAction, rowsFloor, rowsHeight } from '#lib/autoresize.js';
	import { getFieldContext, warnUnlabelled } from '#lib/field-context.js';
	import { getInputGroupContext, inputGroupPadding } from '#lib/input-group-context.js';
	import { isComposing } from '#lib/ime.js';
	import { controlValidity } from '#lib/user-validity.svelte.js';

	export type TextareaSegment = { text: string; mask?: boolean; class?: string };

	type Props = Omit<HTMLTextareaAttributes, 'onsubmit'> & {
		mono?: boolean;
		autoresize?: boolean;
		size?: ControlSize;
		/** Fill the free space of a flex row (`flex: 1 1 0`). */
		grow?: boolean;
		/** `false` pins the box (`flex: none`). */
		shrink?: boolean;
		/** Full-width block. */
		block?: boolean;
		/** Manual resize handle edge, or 'none' to disable. Defaults to a bottom
		 *  handle. With `autoresize` it drags a min-height floor (the textarea
		 *  still grows with content). */
		resize?: 'none' | 'top' | 'bottom';
		/** Error state: danger border + aria-invalid (also styles if a consumer
		 *  sets aria-invalid directly). */
		invalid?: boolean;
		/** Cap the height (with autoresize: stop growing and scroll past this). */
		maxHeight?: string;
		/** Fires with the current value on the `submitOn` key combo. */
		onsubmit?: (value: string) => void;
		submitOn?: 'enter' | 'mod-enter' | 'none';
		/** Split the value into spans for the mirror overlay; the texts must
		 *  concatenate back to the value so glyphs line up 1:1. `mask` keeps a
		 *  span's layout but hides its glyphs under a fill; `class` is added to
		 *  the span. Unset: no overlay, no extra DOM. */
		segments?: (value: string) => TextareaSegment[];
		id?: string;
		'aria-describedby'?: string | null;
		'aria-invalid'?: HTMLTextareaAttributes['aria-invalid'];
		class?: string;
		value?: HTMLTextareaAttributes['value'];
		el?: HTMLTextAreaElement | null;
	};

	let {
		mono = false,
		autoresize = false,
		size,
		grow = false,
		shrink = true,
		block = false,
		resize = 'bottom',
		invalid = false,
		disabled = false,
		maxHeight,
		onsubmit,
		submitOn = 'none',
		segments,
		onkeydown,
		oninput,
		onscroll,
		id,
		'aria-describedby': ariaDescribedby,
		'aria-invalid': ariaInvalid,
		class: klass = '',
		value = $bindable(),
		el = $bindable(null),
		...rest
	}: Props = $props();

	const field = getFieldContext();
	const group = getInputGroupContext();
	const sizeEff = $derived(size ?? group?.size ?? 'md');
	const pad = $derived(group && inputGroupPadding(group));
	const validity = controlValidity(field, () => value);
	const isInvalid = $derived(invalid || !!field?.invalid || !!group?.invalid || validity.invalid);
	const isDisabled = $derived(disabled || !!group?.disabled);
	// One row starts centred in the control height, whatever the text size. The padding stays as lines are added, so the
	// text never moves; once a line fills the height the tier's own padding is left. It follows the text, not the
	// spacing scale, so it is inline and marked as data for the design gate.
	const CENTRED = {
		sm: 'calc(max(var(--sp-1), (var(--control-height-compact) - 1lh) / 2 - var(--edge-width)))',
		md: 'calc(max(var(--sp-2), (var(--control-height-default) - 1lh) / 2 - var(--edge-width)))',
		lg: 'calc(max(var(--sp-3), (var(--control-height-large) - 1lh) / 2 - var(--edge-width)))'
	};
	const padBlock = $derived(Number(rest.rows) === 1 ? CENTRED[sizeEff] : undefined);

	$effect(() => warnUnlabelled(el, 'Textarea'));

	// Grouped: report whether the content needs more than one row when laid out
	// with the single-line padding (measured in that layout so the bar cannot
	// flip back and forth), which moves the adornments into a bar under the text.
	// An empty field has no content height: its scrollHeight counts the placeholder.
	function probeBar() {
		if (!el || !group) return;
		const node = el;
		const wasBar = node.classList.contains('bar');
		const prevHeight = node.style.height;
		const floor = parseFloat(node.style.minHeight) || 0;
		const prevStart = node.style.paddingInlineStart;
		const prevEnd = node.style.paddingInlineEnd;
		const single = inputGroupPadding({
			size: group.size,
			leadingW: group.leadingW,
			trailingW: group.trailingW,
			bar: false
		});
		node.classList.remove('bar');
		node.style.paddingInlineStart = single.start;
		node.style.paddingInlineEnd = single.end;
		node.style.height = 'auto';
		node.style.minHeight = '';
		const cs = getComputedStyle(node);
		const borders = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
		const content = node.value === '' ? 0 : node.scrollHeight + borders;
		const height = Math.max(content, floor, rowsFloor(node));
		const oneRow = Math.max(rowsHeight(node, 1), parseFloat(cs.minHeight) || 0);
		node.style.height = prevHeight;
		node.style.paddingInlineStart = prevStart;
		node.style.paddingInlineEnd = prevEnd;
		if (floor) node.style.minHeight = `${floor}px`;
		if (wasBar) node.classList.add('bar');
		group.setBar(height > oneRow + 1);
	}
	$effect(() => {
		if (!group) return;
		void value;
		void group.leadingW;
		void group.trailingW;
		probeBar();
	});
	$effect(() => {
		if (!el || !group || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(probeBar);
		ro.observe(el);
		return () => ro.disconnect();
	});

	const handleEdge = $derived(resize);
	const showHandle = $derived(handleEdge !== 'none');
	const submitMode = $derived(submitOn === 'none' && onsubmit ? 'mod-enter' : submitOn);

	function handleKeydown(e: KeyboardEvent & { currentTarget: EventTarget & HTMLTextAreaElement }) {
		onkeydown?.(e);
		if (!onsubmit || e.key !== 'Enter' || e.defaultPrevented || submitMode === 'none' || isComposing(e))
			return;
		const mod = e.ctrlKey || e.metaKey;
		const submits =
			submitMode === 'enter' ? !e.shiftKey && !mod && !e.altKey : mod && !e.shiftKey && !e.altKey;
		if (!submits) return;
		e.preventDefault();
		onsubmit(String(value ?? ''));
	}

	let mirror = $state<HTMLDivElement | null>(null);
	const segs = $derived(segments ? segments(String(value ?? '')) : null);

	function syncScroll() {
		if (!el || !mirror) return;
		mirror.scrollTop = el.scrollTop;
		mirror.scrollLeft = el.scrollLeft;
	}
	function handleInput(e: Event & { currentTarget: EventTarget & HTMLTextAreaElement }) {
		oninput?.(e);
		if (segs) syncScroll();
	}
	function handleScroll(e: UIEvent & { currentTarget: EventTarget & HTMLTextAreaElement }) {
		onscroll?.(e);
		if (segs) syncScroll();
	}
	$effect(() => {
		void segs;
		syncScroll();
	});

	// --- manual resize drag (mirrors AppShell/Modal: rAF-throttled pointer drag) ---
	let dragging = $state(false);
	let rafId = 0;
	let startY = 0;
	let startH = 0;
	let lastY = 0;

	function startDrag(e: PointerEvent) {
		if (!el) return;
		dragging = true;
		startY = lastY = e.clientY;
		startH = el.offsetHeight;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		e.preventDefault();
	}
	function onDrag(e: PointerEvent) {
		if (!dragging || !el) return;
		lastY = e.clientY;
		if (rafId) return;
		rafId = requestAnimationFrame(() => {
			rafId = 0;
			if (!el) return;
			// Top handle grows upward (drag up = taller), bottom grows downward.
			const delta = handleEdge === 'top' ? startY - lastY : lastY - startY;
			const next = Math.max(0, startH + delta);
			if (autoresize) {
				// Set a min-height floor and let the autoresize action re-measure
				// (content still wins the lower bound). Dispatch input to re-run it.
				el.style.minHeight = `${next}px`;
				el.dispatchEvent(new Event('input'));
			} else {
				el.style.height = `${next}px`;
			}
		});
	}
	function endDrag(e: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		try {
			(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
		} catch {
			/* already released */
		}
	}
</script>

<div
	class="textarea-wrap"
	class:dragging
	class:grow={grow}
	class:no-shrink={!shrink}
	class:block={block}
	class:grouped={!!group}
	class:bar={!!group?.bar}
	data-tsu="Textarea"
	class:mirrored={!!segs}
>
	{#if segs}
		<div
			bind:this={mirror}
			class="mirror textarea"
			data-tsu-data={padBlock ? 'size' : undefined}
			class:mono
			class:textarea-sm={sizeEff === 'sm'}
			class:textarea-lg={sizeEff === 'lg'}
			class:grouped={!!group}
			class:bar={!!group?.bar}
			class:capped={!!maxHeight}
			style:max-height={maxHeight}
			style:padding-block={padBlock}
			style:padding-inline-start={pad?.start}
			style:padding-inline-end={pad?.end}
			aria-hidden="true"
			data-tsu="TextareaMirror"
		>{#each segs as seg}<span class={seg.class} class:masked={!!seg.mask}>{seg.text}</span>{/each}<span class="tail">{'\u200b'}</span></div>
	{/if}
	{#if autoresize}
		<textarea
			bind:this={el}
			class="textarea {klass}"
			data-tsu-data={padBlock ? 'size' : undefined}
			class:mono
			class:textarea-sm={sizeEff === 'sm'}
			class:textarea-lg={sizeEff === 'lg'}
			class:grouped={!!group}
			class:bar={!!group?.bar}
			class:capped={!!maxHeight}
			class:mirrored={!!segs}
			disabled={isDisabled}
			style:max-height={maxHeight}
			style:padding-block={padBlock}
			style:padding-inline-start={pad?.start}
			style:padding-inline-end={pad?.end}
			bind:value
			{@attach validity.attach}
			use:autoresizeAction={typeof value === 'string' ? value : ''}
			{...rest}
			placeholder={rest.placeholder ?? (field ? ' ' : undefined)}
			onkeydown={onsubmit || onkeydown ? handleKeydown : undefined}
			oninput={segs || oninput ? handleInput : undefined}
			onscroll={segs || onscroll ? handleScroll : undefined}
			id={id ?? field?.id}
			aria-describedby={ariaDescribedby ?? field?.describedBy}
			aria-invalid={ariaInvalid ?? (isInvalid ? 'true' : undefined)}
		></textarea>
	{:else}
		<textarea
			bind:this={el}
			class="textarea {klass}"
			data-tsu-data={padBlock ? 'size' : undefined}
			class:mono
			class:textarea-sm={sizeEff === 'sm'}
			class:textarea-lg={sizeEff === 'lg'}
			class:grouped={!!group}
			class:bar={!!group?.bar}
			class:capped={!!maxHeight}
			class:mirrored={!!segs}
			disabled={isDisabled}
			style:max-height={maxHeight}
			style:padding-block={padBlock}
			style:padding-inline-start={pad?.start}
			style:padding-inline-end={pad?.end}
			bind:value
			{@attach validity.attach}
			{...rest}
			placeholder={rest.placeholder ?? (field ? ' ' : undefined)}
			onkeydown={onsubmit || onkeydown ? handleKeydown : undefined}
			oninput={segs || oninput ? handleInput : undefined}
			onscroll={segs || onscroll ? handleScroll : undefined}
			id={id ?? field?.id}
			aria-describedby={ariaDescribedby ?? field?.describedBy}
			aria-invalid={ariaInvalid ?? (isInvalid ? 'true' : undefined)}
		></textarea>
	{/if}
	{#if showHandle}
		<div
			class="resize-handle resize-{handleEdge}"
			style:left={group && !group.bar ? `${group.leadingW}px` : undefined}
			style:right={group && !group.bar ? `${group.trailingW}px` : undefined}
			onpointerdown={startDrag}
			onpointermove={onDrag}
			onpointerup={endDrag}
			onpointercancel={endDrag}
			role="separator"
			aria-orientation="horizontal"
			aria-label={kitLabel('resize')}
		></div>
	{/if}
</div>

<style>
	.grow {
		flex: 1 1 0;
		min-width: 0;
	}
	.no-shrink {
		flex: none;
	}
	.block {
		display: flex;
		width: 100%;
	}
	.textarea-wrap {
		position: relative;
		display: flex;
	}
	/* The wrap dims as one so the resize grip fades with the field; inside an
	   InputGroup the group dims instead. */
	.textarea-wrap:has(.textarea:disabled):not(.grouped) {
		opacity: var(--disabled-opacity);
	}
	.textarea {
		width: 100%;
		/* Horizontal padding matches Input/Button; vertical padding is tighter
		   (--sp-2) so a single line-box + border actually fits the 2.5rem floor —
		   --sp-3 top+bottom would overshoot it and a `rows={1}` textarea would
		   render taller than the buttons it sits beside. */
		padding: var(--sp-2) var(--control-px-md);
		background: var(--control-fill);
		border: var(--edge-width) solid var(--control-edge);
		border-radius: var(--r-md);
		box-shadow: var(--control-shadow);
		color: var(--text);
		transition: border-color var(--dur-fast) ease;
		/* Custom handle replaces the native grip; never show the native one. */
		resize: none;
		/* Match the single-row height of Button/Input so a `rows={1}` textarea
		   lines up with them; the native `rows` attribute grows it from here. */
		min-height: var(--control-height-default);
		font-size: var(--control-fs-md);
		line-height: var(--lh-tight);
		font-family: inherit;
		white-space: pre-wrap;
		overflow-wrap: break-word;
		word-break: normal;
		tab-size: 4;
	}
	/* Mirror overlay: same box, font and wrapping as the textarea; the textarea
	   above it keeps its border, caret and selection but shows no glyphs. */
	.textarea-wrap.mirrored {
		isolation: isolate;
	}
	.mirror {
		position: absolute;
		inset: 0;
		z-index: 0;
		box-sizing: border-box;
		min-height: 0;
		overflow: auto;
		border-color: transparent;
		box-shadow: none;
		pointer-events: none;
		transition: none;
	}
	.textarea.mirrored {
		position: relative;
		z-index: 1;
		color: transparent;
		caret-color: var(--text);
		background: transparent;
	}
	.textarea.mirrored::selection {
		color: transparent;
		background: color-mix(in srgb, var(--accent) 30%, transparent);
	}
	.mirrored .resize-handle {
		z-index: 2;
	}
	.mirror .masked {
		color: transparent;
		background: var(--redact);
		border-radius: var(--r-sm);
		box-decoration-break: clone;
	}
	.textarea:focus {
		outline: none;
		border-color: var(--accent);
	}
	.textarea:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
		box-shadow: var(--control-shadow), var(--focus-glow);
	}
	.textarea::placeholder {
		color: var(--text-faint);
		opacity: 1;
	}
	.textarea:disabled {
		cursor: not-allowed;
	}
	.textarea.capped {
		overflow-y: auto;
	}
	.textarea-sm {
		padding: var(--sp-1) var(--control-px-sm);
		font-size: var(--control-fs-sm);
		min-height: var(--control-height-compact);
	}
	.textarea-lg {
		padding: var(--sp-3) var(--control-px-lg);
		font-size: var(--control-fs-lg);
		min-height: var(--control-height-large);
	}
	/* iOS auto-zooms any field under 16px on focus; on touch the size modifiers
	   carry their difference through padding and height alone. */
	@media (pointer: coarse) {
		.textarea {
			font-size: max(16px, var(--control-fs-md));
		}
		.textarea-sm {
			font-size: max(16px, var(--control-fs-sm));
		}
		.textarea-lg {
			font-size: max(16px, var(--control-fs-lg));
		}
	}
	.textarea:is([aria-invalid='true'], :user-invalid),
	.textarea:is([aria-invalid='true'], :user-invalid):focus {
		border-color: var(--danger);
	}
	/* Focus bloom: a solid ring whose soft halo swells, then settles to a quieter glow. */
	.textarea:not(.grouped):focus:not(:global([data-fx-focus='none']) *),
	:global(:is([data-fx-focus='bloom'], [data-fx-focus='label'])) .textarea:not(.grouped):focus:not(:global(:is([data-fx-focus='bloom'], [data-fx-focus='label']) [data-fx-focus='none']) *) {
		outline: var(--focus-ring-width) solid var(--accent);
		outline-offset: 0;
		box-shadow:
			var(--control-shadow),
			0 0 0 var(--focus-ring-width) var(--accent),
			0 0 16px 2px color-mix(in srgb, var(--accent) 24%, transparent);
		animation: focus-bloom var(--dur-fast) var(--ease-out);
	}
	.textarea:is([aria-invalid='true'], :user-invalid):not(.grouped):focus:not(:global([data-fx-focus='none']) *),
	:global(:is([data-fx-focus='bloom'], [data-fx-focus='label'])) .textarea:is([aria-invalid='true'], :user-invalid):not(.grouped):focus:not(:global(:is([data-fx-focus='bloom'], [data-fx-focus='label']) [data-fx-focus='none']) *) {
		outline-color: var(--danger);
		box-shadow:
			var(--control-shadow),
			0 0 0 var(--focus-ring-width) var(--danger),
			0 0 16px 2px color-mix(in srgb, var(--danger) 24%, transparent);
		animation-name: focus-bloom-danger;
	}
	@keyframes focus-bloom {
		0% {
			box-shadow:
				var(--control-shadow),
				0 0 0 0 transparent,
				0 0 0 0 transparent;
		}
		45% {
			box-shadow:
				var(--control-shadow),
				0 0 0 calc(var(--focus-ring-width) + 1px) var(--accent),
				0 0 20px 4px color-mix(in srgb, var(--accent) 32%, transparent);
		}
	}
	@keyframes focus-bloom-danger {
		0% {
			box-shadow:
				var(--control-shadow),
				0 0 0 0 transparent,
				0 0 0 0 transparent;
		}
		45% {
			box-shadow:
				var(--control-shadow),
				0 0 0 calc(var(--focus-ring-width) + 1px) var(--danger),
				0 0 20px 4px color-mix(in srgb, var(--danger) 32%, transparent);
		}
	}
	/* Inside an InputGroup the group draws the focus ring and hands the field
	   an inline padding that clears the overlaid adornments. */
	.textarea.grouped {
		border-radius: var(--r-md);
	}
	.textarea.grouped:not(.bar)::placeholder {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.textarea.grouped:focus-visible {
		outline: none;
		box-shadow: var(--control-shadow);
	}
	.textarea.grouped.bar {
		border-bottom: 0;
		border-end-start-radius: 0;
		border-end-end-radius: 0;
	}
	.textarea-wrap.grouped {
		width: 100%;
	}
	.mono {
		font-family: var(--font-mono);
	}

	/* Drag handle: a thin full-width strip on an edge, with a centered pill grip
	   (a thicker portion of the border) that brightens to the accent on hover /
	   while dragging — mirroring the Modal and AppShell resize grips. */
	.resize-handle {
		position: absolute;
		left: 0;
		right: 0;
		height: 12px;
		cursor: ns-resize;
		touch-action: none;
	}
	.resize-bottom {
		bottom: 0;
	}
	.resize-top {
		top: 0;
	}
	.resize-handle::after {
		content: '';
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		width: 28px;
		height: 3px;
		border-radius: var(--r-pill);
		background: var(--border-strong);
		transition: background-color var(--dur-fast) ease;
	}
	.resize-bottom::after {
		bottom: var(--sp-0-5);
	}
	.resize-top::after {
		top: var(--sp-0-5);
	}
	.dragging .resize-handle::after {
		background: var(--accent);
	}
	@media (hover: hover) and (pointer: fine) {
		.textarea:hover:not(:disabled, :focus, [aria-invalid='true'], :user-invalid) {
			border-color: var(--control-edge-hover);
		}
		.resize-handle:hover::after {
			background: var(--accent);
		}
	}
</style>
