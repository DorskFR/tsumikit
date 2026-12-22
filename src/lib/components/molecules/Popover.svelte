<script lang="ts">
	// Floating panel built on the native Popover API. The platform gives us the
	// top layer (no z-index races, renders above dialogs/sticky headers), light
	// dismiss (click-outside), Escape-to-close and focus wiring between the
	// invoker and the panel — declaratively via the `popovertarget` / `popover`
	// attributes. We add explicit `aria-expanded` / `aria-haspopup` on the
	// trigger (the implicit popover semantics are not exposed uniformly by
	// assistive tech), the panel role, and smart placement: position the panel
	// against its trigger and flip into the viewport when it would overflow. (CSS anchor positioning would replace the JS here once it
	// ships beyond Chromium; the popover semantics above are the hard part and
	// are broadly supported today.)
	import { tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { formatCount, hasCount } from '#lib/count.js';
	import { place } from '#lib/floating.js';
	import { controlTier, getControlSizeContext } from '#lib/size-context.js';
	import { playSound } from '#lib/sound.js';
	import Toggle from './Toggle.svelte';
	import { HOVER_CLOSE_GRACE, HOVER_OPEN_DELAY, createHoverIntent, opensOnHover } from './popover-hover.js';
	import { cutTitle } from './cut-title.js';

	type Placement = 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';
	type TriggerVariant = 'default' | 'primary' | 'ghost' | 'danger' | 'toggle';
	type TriggerTone = 'none' | 'accent' | 'success' | 'info' | 'warn' | 'danger';
	type TriggerSize = 'sm' | 'md' | 'lg';
	type PanelRole = 'dialog' | 'menu' | 'listbox' | 'group';
	type HasPopup = 'menu' | 'dialog' | 'listbox' | true;

	type Own = {
		placement?: Placement;
		gap?: number;
		/** Accessible name for the trigger. */
		label: string;
		/** Trigger content (rendered inside a button that owns the popover wiring). */
		trigger: Snippet;
		/** Panel content. Receives `{ close }` to dismiss the panel from inside;
		 *  zero-argument snippets keep working. */
		children: Snippet<[{ close: () => void }]>;
		/** Extra class on the trigger button, for a stylesheet you already load
		 *  globally. Your *scoped* CSS cannot reach it: the element is rendered by
		 *  `Popover`, so it carries `Popover`'s scope hash, not yours, and a
		 *  selector like `.toolbar .my-trigger` matches nothing. Use `style`, or a
		 *  `:global(.pop-trigger)` descendant selector from your own root. */
		triggerClass?: string;
		/** Drop the default ghost-icon chrome so the trigger is an unstyled button
		 *  you fully own (pair with `triggerClass`). */
		bare?: boolean;
		/** Button-compatible trigger chrome. Omitting every chrome prop preserves
		 *  the original ghost icon-button trigger. `toggle` renders the trigger as
		 *  the `Toggle` chip itself, so a trigger and a Toggle side by side share
		 *  one box — `size`, `pill` and `pressed` behave as they do on `Toggle`. */
		variant?: TriggerVariant;
		/** `variant="toggle"` only: paint the chip in its "on" tint. */
		pressed?: boolean;
		tone?: TriggerTone;
		size?: TriggerSize;
		/** Shared square box scale (`--box-xs/sm/md/lg`) for an icon-only trigger,
		 *  pinning the square exactly. The default trigger floors at the `sm` box
		 *  and grows with its content; override that floor with
		 *  `style="min-width: …; min-height: …"` for any other square. */
		box?: 'xs' | 'sm' | 'md' | 'lg';
		/** Fully rounded trigger (`--r-pill`), as on `Button`. */
		pill?: boolean;
		/** Uniform toolbar/composer control height; follows a sized `Cluster`. */
		control?: boolean;
		block?: boolean;
		/** Icon-only triggers grow a touch hit slab on coarse pointers; `compact` opts out. */
		hitArea?: 'auto' | 'compact';
		/** Corner count indicator on the trigger, as on `Button`: hidden at
		 *  0/undefined, capped at `countMax+`, the exact number joins `label`. */
		count?: number;
		countMax?: number;
		/** Corner dot on the trigger while there is no count, as on `Button`; `dotLabel` joins `label`. */
		dot?: boolean;
		dotLabel?: string;
		disabled?: boolean;
		/** `hover` adds pointer-driven opening on fine pointers; click, Enter and
		 *  touch keep working so keyboard and touch users reach the same panel. */
		openOn?: 'click' | 'hover';
		/** Delay before a hover opens the panel. */
		hoverDelay?: number;
		/** Render the trigger as a link so it can navigate while still revealing
		 *  the panel; an `a` without `href` toggles the panel like a button. */
		as?: 'button' | 'a';
		href?: string;
		/** ARIA role of the panel. */
		role?: PanelRole;
		/** `aria-haspopup` announced on the trigger. */
		haspopup?: HasPopup;
		/** Bindable open state; setting it opens or closes the panel, even before its first open. */
		open?: boolean;
		onopen?: () => void;
		onclose?: () => void;
		class?: string;
		style?: string;
		/** Class / inline style on the floating panel. */
		panelClass?: string;
		panelStyle?: string;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
	};

	let {
		placement = 'bottom-start',
		gap = 6,
		label,
		trigger,
		children,
		triggerClass = '',
		bare = false,
		variant,
		pressed = false,
		tone = 'none',
		size,
		box,
		pill = false,
		control = false,
		block = false,
		hitArea = 'auto',
		count,
		countMax = 99,
		dot = false,
		dotLabel,
		disabled = false,
		openOn = 'click',
		hoverDelay = HOVER_OPEN_DELAY,
		as = 'button',
		href,
		role = 'dialog',
		haspopup = 'dialog',
		open = $bindable(false),
		onopen,
		onclose,
		class: klass = '',
		style: styleProp = '',
		panelClass = '',
		panelStyle = '',
		sound = true,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, keyof Own> & Own = $props();

	// The Toggle chip is not restyled here, it is rendered: the trigger *is* a
	// `Toggle`, so the two cannot drift apart. A link trigger keeps the canonical
	// chrome — `Toggle` is always a button.
	const sizeContext = getControlSizeContext();
	const tier = $derived(controlTier(control, size, sizeContext));
	const toggleChrome = $derived(variant === 'toggle' && as === 'button');
	const canonicalChrome = $derived(
		!toggleChrome && (variant !== undefined || tone !== 'none' || size !== undefined || control || block)
	);
	const isCounted = $derived(hasCount(count));
	const countText = $derived(hasCount(count) ? formatCount(count, countMax) : '');
	const isDotted = $derived(dot && !isCounted);
	const triggerName = $derived(isCounted ? `${label}, ${count}` : isDotted && dotLabel ? `${label}, ${dotLabel}` : label);
	// The count pill or dot is absolutely positioned against the chip, which therefore
	// needs to be its containing block.
	const toggleStyle = $derived([isCounted || isDotted ? 'position:relative' : '', styleProp].filter(Boolean).join(';'));

	const id = `pop-${Math.random().toString(36).slice(2, 8)}`;
	let triggerEl = $state<HTMLElement | null>(null);
	let panelEl = $state<HTMLDivElement | null>(null);
	// Panel content is mounted only once open, then kept alive so reopening is
	// instant. The panel element itself always renders — the native
	// `popovertarget` wiring needs its id present in the DOM at all times.
	let opened = $state(untrack(() => open));
	// A static (server-rendered) page has no top layer: `data-open` marks the panel that would show.
	const serverRender = typeof window === 'undefined';

	let shown = false;
	// An `open` that is already true on mount is a sync, not a transition: no sound.
	let quiet = open;
	// Keyboard opens skip the enter animation (`data-instant`).
	let instant = false;

	$effect(() => {
		if (!panelEl) return;
		if (open && !shown) show();
		else if (!open && shown) close();
	});

	function close() {
		try {
			panelEl?.hidePopover();
		} catch {}
	}

	function show() {
		try {
			panelEl?.showPopover();
		} catch {}
	}

	function toggle() {
		if (open) close();
		else show();
	}

	let hoverOpened = false;

	const hover = createHoverIntent({
		open: () => {
			if (shown) return;
			hoverOpened = true;
			show();
		},
		close,
	});
	$effect(() => () => {
		hover.cancel();
		follow(false);
	});

	function onPointerEnter(e: PointerEvent) {
		if (disabled || !opensOnHover(openOn, e.pointerType)) return;
		if (open) hover.cancel();
		else hover.enter(hoverDelay);
	}

	function onPointerLeave(e: PointerEvent) {
		if (!opensOnHover(openOn, e.pointerType)) return;
		if (open && (!hoverOpened || panelEl?.contains(document.activeElement))) {
			hover.cancel();
			return;
		}
		hover.leave(HOVER_CLOSE_GRACE);
	}

	function onPanelPointerEnter(e: PointerEvent) {
		if (opensOnHover(openOn, e.pointerType)) hover.cancel();
	}

	function onPanelFocusIn() {
		hover.cancel();
	}

	// A link trigger cannot carry `popovertarget`, so it toggles by hand — unless
	// it has an href, where the click belongs to the navigation.
	function onTriggerClick(e: MouseEvent) {
		if (as !== 'a') return;
		if (disabled) {
			e.preventDefault();
			return;
		}
		hover.cancel();
		if (href === undefined) {
			e.preventDefault();
			toggle();
		}
	}

	function onTriggerKeydown(e: KeyboardEvent) {
		if (disabled) return;
		const key = e.key;
		if (key === 'ArrowDown' && !open) {
			e.preventDefault();
			hover.cancel();
			instant = true;
			show();
			return;
		}
		if (key !== 'Enter' && key !== ' ') return;
		instant = !open;
		if (as !== 'a' || href !== undefined) return;
		e.preventDefault();
		hover.cancel();
		toggle();
	}

	const triggerAttrs = $derived(
		as === 'a'
			? {
					href: disabled ? undefined : href,
					tabindex: 0,
					role: href === undefined ? 'button' : undefined,
					'aria-disabled': disabled ? ('true' as const) : undefined,
				}
			: { type: 'button' as const, popovertarget: id, disabled }
	);

	// A fixed panel already shifted right shrinks to the room left of it, so it
	// is measured from the viewport's left edge before being placed again.
	function reposition() {
		if (!triggerEl || !panelEl) return;
		panelEl.style.left = '0px';
		fit(triggerEl, panelEl);
		place(triggerEl, panelEl, placement, gap);
	}

	// A panel taller than the room on either side of the trigger is capped at the
	// larger side and scrolls inside; `place` then lands it on that side. The cap
	// comes off before measuring: when an inner list does the scrolling, a capped
	// panel's scrollHeight is the cap, so it would uncap, grow, re-cap and flip
	// sides on every ResizeObserver tick.
	function fit(t: HTMLElement, p: HTMLElement) {
		p.style.removeProperty('max-height');
		const natural = p.scrollHeight + p.offsetHeight - p.clientHeight;
		const r = t.getBoundingClientRect();
		const below = document.documentElement.clientHeight - r.bottom - 2 * gap;
		const above = r.top - 2 * gap;
		if (natural <= Math.max(below, above)) {
			delete p.dataset.capped;
			return;
		}
		p.style.maxHeight = `${Math.floor(Math.max(below, above, 0))}px`;
		p.dataset.capped = '';
	}

	function onScroll(e: Event) {
		if (e.target instanceof Node && panelEl?.contains(e.target)) return;
		reposition();
	}

	let sizeObserver: ResizeObserver | undefined;

	function follow(on: boolean) {
		if (on) {
			addEventListener('scroll', onScroll, true);
			addEventListener('resize', reposition);
			if (panelEl && typeof ResizeObserver !== 'undefined') {
				sizeObserver ??= new ResizeObserver(() => reposition());
				sizeObserver.observe(panelEl);
			}
			return;
		}
		removeEventListener('scroll', onScroll, true);
		removeEventListener('resize', reposition);
		sizeObserver?.disconnect();
	}

	async function onToggle(e: ToggleEvent) {
		shown = e.newState === 'open';
		if (!shown) hoverOpened = false;
		if (e.newState === 'open') {
			const firstOpen = !opened;
			opened = true;
			open = true;
			if (panelEl) {
				if (instant) panelEl.dataset.instant = '';
				else delete panelEl.dataset.instant;
			}
			instant = false;
			if (!quiet) playSound('open', sound);
			quiet = false;
			// On the first open the content snippet mounts this tick; measure the
			// panel only once it has, so placement accounts for its real size.
			if (firstOpen) await tick();
			reposition();
			follow(true);
			onopen?.();
		} else {
			open = false;
			instant = false;
			follow(false);
			playSound('close', sound);
			onclose?.();
		}
	}
</script>

{#if toggleChrome}
	<Toggle
		{...rest}
		{...triggerAttrs}
		{pressed}
		{pill}
		size={size === 'md' ? 'md' : 'sm'}
		tone={tone === 'none' ? 'accent' : tone}
		data-tsu="Popover"
		class="pop-trigger trigger-toggle {triggerClass} {klass}"
		style={toggleStyle}
		aria-label={triggerName}
		aria-haspopup={haspopup}
		aria-pressed={undefined}
		aria-expanded={open}
		{sound}
		onpointerenter={onPointerEnter}
		onpointerleave={onPointerLeave}
		onkeydown={onTriggerKeydown}
		{@attach (node) => {
			triggerEl = node;
		}}
	>
		{@render trigger()}
		{#if isCounted}<span class="pop-count count-sm" aria-hidden="true">{countText}</span>{:else if isDotted}<span class="pop-dot" aria-hidden="true"></span>{/if}
	</Toggle>
{:else}
	<svelte:element
	this={as}
	bind:this={triggerEl}
	{...rest}
	data-tsu="Popover"
	class="pop-trigger {triggerClass} {klass}"
	style={styleProp}
	class:bare
	class:kit-chrome={!bare && !canonicalChrome && !triggerClass.trim() && !klass.trim()}
	class:canonical={canonicalChrome}
	class:trigger-primary={variant === 'primary'}
	class:trigger-ghost={variant === 'ghost'}
	class:trigger-danger={variant === 'danger'}
	class:trigger-sm={size === 'sm'}
	class:trigger-lg={size === 'lg'}
	class:trigger-control={control}
	class:trigger-control-sm={tier === 'sm'}
	class:trigger-control-md={tier === 'md'}
	class:trigger-control-lg={tier === 'lg'}
	class:trigger-block={block}
	class:trigger-box={box !== undefined}
	class:trigger-box-xs={box === 'xs'}
	class:trigger-box-sm={box === 'sm'}
	class:trigger-box-md={box === 'md'}
	class:trigger-box-lg={box === 'lg'}
	class:trigger-pill={pill}
	class:hit-compact={hitArea === 'compact'}
	class:trigger-tone-accent={tone === 'accent'}
	class:trigger-tone-success={tone === 'success'}
	class:trigger-tone-info={tone === 'info'}
	class:trigger-tone-warn={tone === 'warn'}
	class:trigger-tone-danger={tone === 'danger'}
	class:is-disabled={disabled && as === 'a'}
	class:counted={isCounted || isDotted}
	aria-label={triggerName}
	aria-haspopup={haspopup}
	aria-expanded={open}
	{...triggerAttrs}
	onpointerenter={onPointerEnter}
	onpointerleave={onPointerLeave}
	onclick={onTriggerClick}
	onkeydown={onTriggerKeydown}
>
	{#if canonicalChrome}
		<span class="pop-label" {@attach cutTitle}>{@render trigger()}</span>
	{:else}
		{@render trigger()}
	{/if}
	{#if isCounted}<span class="pop-count" aria-hidden="true">{countText}</span>{:else if isDotted}<span class="pop-dot" aria-hidden="true"></span>{/if}
</svelte:element>
{/if}

<div
	bind:this={panelEl}
	{id}
	popover="auto"
	class="pop-panel {panelClass}"
	style={panelStyle}
	{role}
	aria-label={label}
	data-open={serverRender && open ? '' : undefined}
	ontoggle={onToggle}
	onpointerenter={onPanelPointerEnter}
	onpointerleave={onPointerLeave}
	onfocusin={onPanelFocusIn}
>
	{#if opened}
		{@render children({ close })}
	{/if}
</div>

<style>
	/* Default trigger chrome. A trigger given `class` or `triggerClass` keeps it at
	   zero specificity so that class wins; an unclassed one restates its box in
	   `.kit-chrome`, above a consumer reset such as `.app .row button { padding: 0 }`. */
	:where(.pop-trigger:not(.bare)) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--box-sm);
		min-width: var(--box-sm);
		padding: var(--sp-1);
		border: var(--edge-width) solid transparent;
		border-radius: var(--r-md);
		background: transparent;
		color: var(--text);
		font-size: inherit;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			translate var(--dur-fast) var(--ease),
			scale var(--dur-fast) var(--ease-out);
	}
	.pop-trigger.kit-chrome {
		min-height: var(--box-sm);
		min-width: var(--box-sm);
		padding: var(--sp-1);
		border: var(--edge-width) solid transparent;
		border-radius: var(--r-md);
		background: transparent;
	}
	:where(.pop-trigger:not(.bare)) :global(.icon) {
		font-size: var(--control-icon-md);
	}
	:where(.pop-trigger:not(.bare, .trigger-toggle):active:not(:disabled, .is-disabled)) {
		transition-duration: var(--dur-fast), var(--dur-fast), var(--dur-fast), var(--dur-fast), var(--dur-fast), var(--dur-press);
	}
	.pop-trigger:not(.bare, .trigger-toggle):active:not(:disabled, .is-disabled) {
		scale: var(--press-scale-sm);
	}
	.pop-trigger.canonical:active:not(:disabled, .is-disabled) {
		scale: var(--press-scale);
	}
	@media (hover: hover) and (pointer: fine) {
		:where(.pop-trigger:not(.bare):hover:not(:disabled)) {
			background: var(--bg-elevated-2);
		}
		.pop-trigger.kit-chrome:hover:not(:disabled) {
			background: var(--bg-elevated-2);
		}
		.pop-trigger.canonical:hover:not(:disabled) {
			border-color: var(--accent);
			background: var(--btn-fill);
			box-shadow: var(--btn-shadow-hover);
			translate: 0 calc(-1 * var(--hover-lift));
		}
		.pop-trigger.trigger-primary:hover:not(:disabled) {
			background-color: var(--btn-primary-fill-hover);
			border-color: var(--btn-primary-edge);
			box-shadow: var(--btn-primary-shadow-hover);
		}
		.pop-trigger.trigger-ghost:hover:not(:disabled) {
			background: var(--bg-elevated-2);
			border-color: transparent;
		}
		.pop-trigger.trigger-danger:hover:not(:disabled) {
			background: var(--danger-tint);
			color: var(--danger-text);
			border-color: var(--danger);
		}
		.pop-trigger.trigger-tone-accent:hover:not(:disabled) {
			background: var(--accent-tint);
			color: var(--accent-text);
			border-color: var(--accent);
		}
		.pop-trigger.trigger-tone-success:hover:not(:disabled) {
			background: var(--ok-tint);
			color: var(--ok-text);
			border-color: var(--ok);
		}
		.pop-trigger.trigger-tone-info:hover:not(:disabled) {
			background: var(--info-tint);
			color: var(--info-text);
			border-color: var(--info);
		}
		.pop-trigger.trigger-tone-warn:hover:not(:disabled) {
			background: var(--warn-tint);
			color: var(--warn-text);
			border-color: var(--warn);
		}
		.pop-trigger.trigger-tone-danger:hover:not(:disabled) {
			background: var(--danger-tint);
			color: var(--danger-text);
			border-color: var(--danger);
		}
		.pop-trigger.trigger-primary.trigger-tone-success:hover:not(:disabled) {
			background: color-mix(in oklab, var(--ok) 88%, oklch(from var(--text-on-success) clamp(0, (0.6 - l) * 1000, 1) 0 0));
			border-color: var(--ok);
			color: var(--text-on-success);
		}
	}
	/* Supplying canonical chrome props opts into the same dimensions, variants
	   and state tones as Button while keeping this one native trigger element. */
	.pop-trigger.canonical {
		min-width: 0;
		max-width: 100%;
		min-height: var(--control-height-default);
		padding: var(--sp-2) var(--btn-px-md);
		border-color: var(--btn-edge);
		background: var(--btn-fill);
		box-shadow: var(--btn-shadow);
		font-weight: var(--fw-semibold);
		font-size: var(--control-fs-md);
		line-height: var(--lh-none);
		user-select: none;
		white-space: nowrap;
	}
	.pop-label {
		display: block;
		min-width: 0;
		/* Sideways only: an icon is taller than the label line. */
		overflow-x: clip;
		overflow-y: visible;
		text-overflow: ellipsis;
	}
	.pop-label > :global(:is(.icon, :has(.icon))) {
		vertical-align: middle;
		margin-block: calc(-1 * var(--sp-2));
	}
	/* Several elements are a row laid out like the trigger, as in Button. */
	.pop-label:has(> :global(:not(.icon) ~ :not(.icon))) {
		display: flex;
		flex: 1 1 auto;
		align-items: inherit;
		justify-content: inherit;
		gap: inherit;
	}
	.pop-trigger.trigger-primary {
		background: var(--btn-primary-fill);
		border-color: var(--btn-primary-edge);
		box-shadow: var(--btn-primary-shadow);
		color: var(--text-on-accent);
		font-weight: var(--fw-semibold);
	}
	.pop-trigger.trigger-ghost {
		background: transparent;
		border-color: transparent;
	}
	.pop-trigger.trigger-danger {
		color: var(--danger);
		border-color: var(--danger-edge);
	}
	.pop-trigger.trigger-sm {
		height: var(--control-height-compact);
		min-height: var(--control-height-compact);
		padding: var(--sp-1) var(--btn-px-sm);
		font-size: var(--control-fs-sm);
	}
	.pop-trigger.trigger-sm :global(.icon) {
		font-size: var(--control-icon-sm);
	}
	.pop-trigger.trigger-lg {
		min-height: var(--control-height-large);
		padding: var(--sp-3) var(--btn-px-lg);
		font-size: var(--control-fs-lg);
	}
	.pop-trigger.trigger-lg :global(.icon) {
		font-size: var(--control-icon-lg);
	}
	.pop-trigger.trigger-control {
		height: var(--control-height);
		min-height: var(--control-height);
		padding: 0 var(--sp-3);
	}
	.pop-trigger.trigger-control-sm {
		height: var(--control-height-compact);
		min-height: var(--control-height-compact);
	}
	.pop-trigger.trigger-control-md {
		height: var(--control-height-default);
		min-height: var(--control-height-default);
	}
	.pop-trigger.trigger-control-lg {
		height: var(--control-height-large);
		min-height: var(--control-height-large);
	}
	.pop-trigger.trigger-block {
		width: 100%;
	}
	.pop-trigger.trigger-pill {
		border-radius: var(--r-pill);
	}
	.pop-trigger.trigger-box {
		padding: 0;
		flex: none;
	}
	.pop-trigger.trigger-box-xs {
		width: var(--box-xs);
		min-width: var(--box-xs);
		height: var(--box-xs);
		min-height: var(--box-xs);
	}
	.pop-trigger.trigger-box-sm {
		width: var(--box-sm);
		min-width: var(--box-sm);
		height: var(--box-sm);
		min-height: var(--box-sm);
	}
	.pop-trigger.trigger-box-md {
		width: var(--box-md);
		min-width: var(--box-md);
		height: var(--box-md);
		min-height: var(--box-md);
	}
	.pop-trigger.trigger-box-lg {
		width: var(--box-lg);
		min-width: var(--box-lg);
		height: var(--box-lg);
		min-height: var(--box-lg);
	}
	.pop-trigger:not(.canonical, .hit-compact) {
		position: relative;
	}
	.pop-trigger:not(.canonical, .hit-compact)::after {
		content: '';
		position: absolute;
		inset-block: var(--hit-slab-block);
		inset-inline-start: var(--hit-slab-inline);
		inset-inline-end: 0;
	}
	/* Coarse pointers: every trigger, chrome props or not, extends its hit area towards
	   --touch-target via an invisible slab; layout does not move. Same geometry as
	   Button.svelte: no inline-end growth, at most the kit's tightest gap towards the inline start; a side with no
	   sibling element (only popover panels after it) grows the full way, unless the trigger fills a composite's cell. */
	@media (pointer: coarse) {
		.pop-trigger:not(.hit-compact) {
			position: relative;
		}
		.pop-trigger:not(.hit-compact)::after {
			content: '';
			position: absolute;
			inset-block: max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(var(--sp-3) / -2 - var(--edge-width)));
			inset-inline-start: max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(-1 * var(--sp-1)));
			inset-inline-end: 0;
		}
		.pop-trigger.bare:not(.hit-compact)::after {
			inset-block: max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(var(--sp-3) / -2));
		}
		.pop-trigger:not(.hit-compact, .trigger-block):first-child::after {
			inset-inline-start: min(0px, calc((100% - var(--touch-target)) / 2));
		}
		.pop-trigger:not(.hit-compact, .trigger-block):not(:has(~ :not(.pop-panel)))::after {
			inset-inline-end: min(0px, calc((100% - var(--touch-target)) / 2));
		}
	}
	.pop-trigger.trigger-tone-accent {
		color: var(--accent);
		border-color: var(--accent-edge);
	}
	.pop-trigger.trigger-tone-success {
		color: var(--ok);
		border-color: var(--ok-edge);
	}
	.pop-trigger.trigger-tone-info {
		color: var(--info);
		border-color: var(--info-edge);
	}
	.pop-trigger.trigger-tone-warn {
		color: var(--warn);
		border-color: var(--warn-edge);
	}
	.pop-trigger.trigger-tone-danger {
		color: var(--danger);
		border-color: var(--danger-edge);
	}
	.pop-trigger.trigger-primary.trigger-tone-success {
		background: var(--ok);
		border-color: var(--ok);
		color: var(--text-on-success);
	}
	.pop-trigger:disabled,
	.pop-trigger.is-disabled {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
	.pop-trigger.is-disabled {
		pointer-events: none;
	}
	:where(a.pop-trigger) {
		cursor: pointer;
		text-decoration: none;
	}
	/* Corner count, the same pill Button paints: anchored to the top-right
	   corner and pulled half outside it so the trigger keeps its own box. */
	.pop-trigger.counted {
		position: relative;
	}
	.pop-count {
		position: absolute;
		top: 0;
		right: 0;
		transform: translate(45%, -45%);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-width: 1.125rem;
		height: 1.125rem;
		padding: 0 var(--sp-1);
		border-radius: var(--r-pill);
		background: var(--accent);
		color: var(--text-on-accent);
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-none);
		white-space: nowrap;
		pointer-events: none;
	}
	.trigger-sm .pop-count,
	.bare .pop-count,
	.pop-count.count-sm {
		min-width: 1rem;
		height: 1rem;
		font-size: var(--fs-micro);
	}
	.trigger-primary .pop-count {
		background: var(--text-on-accent);
		color: var(--accent);
	}
	.pop-dot {
		position: absolute;
		top: 0;
		right: 0;
		transform: translate(10%, -10%);
		width: 0.625rem;
		height: 0.625rem;
		border-radius: var(--r-pill);
		background: var(--accent);
		pointer-events: none;
		forced-color-adjust: none;
	}
	.trigger-primary .pop-dot {
		background: var(--text-on-accent);
	}
	/* `bare`: strip the chrome down to a plain button the consumer styles. */
	:where(.pop-trigger.bare) {
		display: inline;
		padding: 0;
		border: 0;
		border-radius: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-size: inherit;
		line-height: inherit;
		vertical-align: baseline;
		cursor: pointer;
	}
	.pop-panel {
		position: fixed;
		box-sizing: border-box;
		margin: 0;
		inset: auto; /* JS sets top/left; the popover lives in the top layer */
		min-width: 10rem;
		max-width: min(22rem, calc(100vw - 2 * var(--sp-3)));
		padding: var(--sp-1);
		background: var(--raised-fill);
		color: var(--text);
		border: var(--edge-width) solid var(--raised-edge);
		border-radius: var(--r-md);
		box-shadow: var(--raised-shadow);
		transform-origin: top left;
		opacity: 0;
		scale: var(--enter-scale);
		transition:
			opacity var(--dur-exit) var(--ease-out),
			scale var(--dur-exit) var(--ease-out),
			translate var(--dur-exit) var(--ease-out),
			display var(--dur-exit) allow-discrete,
			overlay var(--dur-exit) allow-discrete;
	}
	.pop-panel[data-capped] {
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.pop-panel:popover-open {
		opacity: 1;
		scale: 1;
		translate: 0;
		transition-duration: var(--dur-base);
	}
	.pop-panel[data-open]:not([popover]) {
		opacity: 1;
		scale: 1;
		translate: 0;
	}
	@starting-style {
		.pop-panel:popover-open {
			opacity: 0;
			scale: var(--enter-scale);
			translate: var(--tsu-shift, 0 calc(-1 * var(--shift-sm)));
		}
	}
	.pop-panel[data-instant] {
		transition-duration: var(--dur-instant);
	}
</style>
