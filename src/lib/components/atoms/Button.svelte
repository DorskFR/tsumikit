<script lang="ts">
	import Icon, { isIconName } from '#lib/components/atoms/Icon.svelte';
	import { getButtonGroupContext } from '#lib/button-group-context.js';
	import { formatCount, hasCount } from '#lib/count.js';
	import { pending } from '#lib/pending.svelte.js';
	import { playSound } from '#lib/sound.js';
	import type { ControlSize } from '#lib/size.js';
	import { controlTier, getControlSizeContext } from '#lib/size-context.js';
	import { canonicalTone, type Tone } from '#lib/tone.js';
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type ButtonProps = HTMLButtonAttributes & {
		// `link`: no box at all — an inline text action coloured like a link
		// (or like `tone` when set), underlined on hover/focus.
		variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'link';
		// Semantic state tint layered on top of the variant: tints text/border and
		// adds a subtle fill on hover. For stateful controls — an "on"/active toggle
		// (`accent`), positive actions (`success`), or cost/severity states.
		tone?: Tone | 'none';
		size?: ControlSize | 'xl';
		control?: boolean;
		// Fully rounded ends (`--r-pill`) on any size/variant.
		pill?: boolean;
		block?: boolean;
		// Fill the available width of a flex/Cluster row (flex: 1). `block` stretches
		// to 100% (grid/stack); `grow` shares a flex row with siblings.
		grow?: boolean;
		// `shrink={false}` pins the button to its intrinsic width in a flex row
		// (flex: none, top-aligned) so a growing sibling can't squash it.
		shrink?: boolean;
		// Render as a link (`<a href>`) while keeping button chrome — for navigations
		// and open-in-new-tab actions that shouldn't be a bare <a>. Setting `href`
		// implies `as="a"`.
		as?: 'button' | 'a';
		href?: string;
		target?: string;
		rel?: string;
		// Square icon-only tap target (IconButton), `--box-md` unless
		// `box` says otherwise. `iconInline` is the borderless, compact variant
		// (chip-remove ✕, inline edit ✎); pair with `hoverDanger` to tint it red on
		// hover (delete affordances).
		icon?: boolean;
		// Shared square box scale (`--box-xs/sm/md/lg`): always square, no padding,
		// never flexes. Implies an icon-only control.
		box?: 'xs' | 'sm' | 'md' | 'lg';
		// Square text/icon control whose side equals the current height contract:
		// `size` tier, or the control height with `control`.
		square?: boolean;
		// Outlined `--box-lg`-tall chip (header/toolbar action): a square for a lone
		// glyph, otherwise sized to its text. Pairs with `tone` for tinted severity chips.
		chip?: boolean;
		iconInline?: boolean;
		hoverDanger?: boolean;
		// Hide `[data-label]` children below 40rem viewport (`mobile`) or 30rem
		// container (`container`) so the button becomes icon-only; the hidden text
		// becomes the aria-label unless one is set.
		collapseLabel?: 'never' | 'mobile' | 'container';
		// Icon-only/square buttons grow a touch hit slab on coarse pointers without
		// moving layout; `compact` opts out in dense tables.
		hitArea?: 'auto' | 'compact';
		// Async/busy state: shows a spinner, blocks clicks, sets aria-busy and
		// aria-disabled. Stays focusable (no native disabled) so focus survives the
		// toggle, while clicks stay blocked (so a double-submit can't fire). `'done'`
		// is the settled state after a busy run: clickable again, a check beside
		// the label (with `loadingStyle="morph"` the label springs back in).
		loading?: boolean | 'done';
		// How a busy button shows it: an inline spinner before the label, the label
		// morphing into a centred spinner at constant width, or a progress fill
		// pouring in from the left (driven by `progress`).
		loadingStyle?: 'spinner' | 'morph' | 'fill';
		// Calm loading: the visual waits `loadingDelay` ms and then stays at least
		// `loadingMin` ms; aria-busy and the click block follow `loading` at once.
		// 0 for both shows and hides with `loading`.
		loadingDelay?: number;
		loadingMin?: number;
		// 0–1 for `loadingStyle="fill"`; omit for an indeterminate idle fill.
		progress?: number;
		// Text beside the check in the `'done'` state; defaults to the children.
		// With `morph`, keep the children constant and set this instead so both
		// stacked labels size the button and its width never changes.
		doneLabel?: string;
		// Corner count indicator (unread, selected, pending). Hidden at 0/undefined;
		// shows `${countMax}+` past the cap while the accessible name carries the
		// exact number.
		count?: number;
		countMax?: number;
		// A dot in the count's corner while there is no count: something new, no number.
		// `dotLabel` joins the accessible name; without it the dot is visual only.
		dot?: boolean;
		dotLabel?: string;
		// `stacked`: a hotbar slot, `glyph` over the label, height following `size`.
		layout?: 'inline' | 'stacked';
		// Leading glyph (above the label when stacked): a registry icon name, any
		// other text (emoji, ■), or a snippet.
		glyph?: Snippet | string;
		// Key hint in the top-left corner, also exposed as `aria-keyshortcuts`.
		// Display only: the app binds the key.
		shortcut?: string;
		// Two-state toggle: sets `aria-pressed`.
		pressed?: boolean;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		class?: string;
		children?: Snippet;
	};

	let {
		variant = 'default',
		tone = 'none',
		size: sizeProp,
		control: controlProp,
		pill = false,
		block = false,
		grow = false,
		shrink = true,
		as = 'button',
		href,
		icon = false,
		box,
		square = false,
		chip = false,
		iconInline = false,
		hoverDanger = false,
		collapseLabel: collapseLabelProp,
		hitArea = 'auto',
		loading = false,
		loadingStyle = 'spinner',
		loadingDelay,
		loadingMin,
		progress,
		doneLabel,
		count,
		countMax = 99,
		dot = false,
		dotLabel,
		layout = 'inline',
		glyph,
		shortcut,
		pressed,
		sound = true,
		type = 'button',
		disabled = false,
		title,
		onclick,
		class: klass = '',
		children,
		...rest
	}: ButtonProps = $props();
	const t = $derived(canonicalTone(tone));
	const group = getButtonGroupContext();
	const sized = $derived(sizeProp ?? group?.size);
	const size = $derived(sized ?? 'md');
	const control = $derived(controlProp ?? group?.control ?? false);
	const collapseLabel = $derived(collapseLabelProp ?? group?.collapseLabel ?? 'never');
	const sizeContext = getControlSizeContext();
	const tier = $derived(controlTier(control, sized, sizeContext));

	// A link-flavoured Button is a real <a>; native `disabled`/`type` don't apply,
	// so a disabled link drops `href` (no focus, no keyboard activation); a busy
	// one keeps it so focus survives, and its clicks are cancelled.
	const tag = $derived(href !== undefined || as === 'a' ? 'a' : 'button');
	const busy = $derived(loading === true);
	const spin = pending(() => busy, () => ({ delay: loadingDelay, min: loadingMin }));
	const spinning = $derived(spin.visible);
	const done = $derived(loading === 'done');
	const layered = $derived(loadingStyle !== 'spinner');
	const fillProgress = $derived(loadingStyle === 'fill' && progress !== undefined ? Math.min(1, Math.max(0, progress)) : 0);
	const inactive = $derived(disabled || busy);
	const elementAttrs = $derived(
		tag === 'a'
			? disabled
				? { href: undefined, role: 'link', 'aria-disabled': true }
				: { href, 'aria-disabled': busy ? 'true' : rest['aria-disabled'] }
			: { type, disabled, 'aria-disabled': busy && !disabled ? 'true' : rest['aria-disabled'] }
	);
	const handleClick = (e: Parameters<NonNullable<typeof onclick>>[0]) => {
		if (inactive) {
			e.preventDefault();
			return;
		}
		const ariaOff = rest['aria-disabled'] === true || rest['aria-disabled'] === 'true';
		if (!ariaOff) playSound('click', sound);
		onclick?.(e);
	};

	const counted = $derived(hasCount(count));
	const countText = $derived(hasCount(count) ? formatCount(count, countMax) : '');
	const dotted = $derived(dot && !counted);
	const markText = $derived(counted ? `, ${count}` : dotted && dotLabel ? `, ${dotLabel}` : '');
	// aria-label replaces the content as the accessible name, so the count is
	// folded into it; without one the sr-only span below is read after the label.
	const withCount = (name: string) => name + markText;

	const stacked = $derived(layout === 'stacked');
	const labelled = $derived(!(icon || box !== undefined || square || iconInline || chip));
	let cutLabel = $state<string | undefined>(undefined);
	// An icon with nothing after it needs no gap. CSS cannot tell: `:only-child` ignores text.
	let loneIcon = $state(false);
	const watchLabel = (node: HTMLElement) => {
		const sync = () => {
			const [first, ...more] = Array.from(node.childNodes).filter((n) => n instanceof Element || (n instanceof Text && n.data.trim()));
			loneIcon = more.length === 0 && first instanceof Element && first.matches('.icon');
			cutLabel = node.scrollWidth > node.clientWidth + 1 ? node.textContent?.trim() || undefined : undefined;
		};
		sync();
		const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(sync);
		resize?.observe(node);
		const mutate = new MutationObserver(sync);
		mutate.observe(node, { childList: true, characterData: true, subtree: true });
		return () => {
			resize?.disconnect();
			mutate.disconnect();
			cutLabel = undefined;
			loneIcon = false;
		};
	};
	const keyHint = $derived(shortcut?.trim() || undefined);

	let el = $state<HTMLElement | null>(null);
	const explicitName = $derived(rest['aria-label'] ?? rest['aria-labelledby']);
	let hiddenLabel = $state<string | undefined>(undefined);
	const ariaLabel = $derived(rest['aria-label'] ? withCount(rest['aria-label']) : hiddenLabel);
	$effect(() => {
		if (!el || collapseLabel === 'never' || explicitName) return;
		const node = el;
		const sync = () => {
			const labels = Array.from(node.querySelectorAll('[data-label]'), (n) => n.textContent?.trim())
				.filter(Boolean)
				.join(' ');
			hiddenLabel = labels ? withCount(labels) : undefined;
		};
		sync();
		const observer = new MutationObserver(sync);
		observer.observe(node, { childList: true, characterData: true, subtree: true });
		return () => {
			observer.disconnect();
			hiddenLabel = undefined;
		};
	});
</script>

<svelte:element
	this={tag}
	bind:this={el}
	data-tsu="Button"
	{...rest}
	{...elementAttrs}
	aria-label={ariaLabel}
	aria-busy={busy || undefined}
	aria-pressed={pressed ?? rest['aria-pressed']}
	aria-keyshortcuts={rest['aria-keyshortcuts'] ?? keyHint}
	title={title ?? cutLabel}
	class="btn {klass}"
	class:btn-grow={grow}
	class:btn-primary={variant === 'primary'}
	class:btn-ghost={variant === 'ghost'}
	class:btn-danger={variant === 'danger' || (t === 'danger' && variant === 'default')}
	class:btn-link={variant === 'link'}
	class:btn-pill={pill}
	class:no-shrink={!shrink}
	class:btn-sm={size === 'sm'}
	class:btn-lg={size === 'lg'}
	class:btn-xl={size === 'xl'}
	class:btn-control={control}
	class:btn-control-sm={tier === 'sm'}
	class:btn-control-md={tier === 'md'}
	class:btn-control-lg={tier === 'lg'}
	class:btn-block={block}
	class:btn-icon={icon}
	class:btn-box={box !== undefined}
	class:btn-box-xs={box === 'xs'}
	class:btn-box-sm={box === 'sm'}
	class:btn-box-md={box === 'md'}
	class:btn-box-lg={box === 'lg'}
	class:btn-square={square}
	class:btn-chip={chip}
	class:btn-collapse-mobile={collapseLabel === 'mobile'}
	class:btn-collapse-container={collapseLabel === 'container'}
	class:btn-collapse-always={collapseLabel === 'always'}
	class:hit-compact={hitArea === 'compact'}
	class:btn-tone-accent={t === 'accent'}
	class:btn-tone-success={t === 'ok'}
	class:btn-tone-info={t === 'info'}
	class:btn-tone-warn={t === 'warn'}
	class:btn-tone-danger={t === 'danger'}
	class:btn-icon-inline={iconInline}
	class:hover-danger={hoverDanger}
	class:loading={spinning}
	class:btn-busy={busy}
	class:btn-done={done}
	class:btn-morph={loadingStyle === 'morph'}
	class:btn-fill={loadingStyle === 'fill'}
	class:btn-counted={counted || dotted}
	class:btn-stacked={stacked}
	class:btn-hinted={keyHint !== undefined}
	onclick={handleClick}
>
	{#if loadingStyle === 'fill'}<span class="btn-fill-bar" style:scale="{fillProgress} 1" aria-hidden="true"></span>{/if}
	{#if spinning && !layered}<span class="btn-spinner" aria-hidden="true"></span>{:else if done && !layered}<span class="btn-check" aria-hidden="true"><Icon name="check" /></span>{/if}
	{#if glyph !== undefined}
		<span class="btn-glyph" aria-hidden="true">
			{#if typeof glyph !== 'string'}{@render glyph()}{:else if isIconName(glyph)}<Icon name={glyph} />{:else}{glyph}{/if}
		</span>
	{/if}
	{#if stacked}
		<span class="btn-stack-label">{@render children?.()}</span>
	{:else if layered}
		<span class="btn-layers">
			<span class="btn-layer btn-layer-label">{@render children?.()}</span>
			{#if loadingStyle === 'morph'}
				<span class="btn-layer btn-layer-spin" aria-hidden="true"></span>
				<span class="btn-layer btn-layer-done" aria-hidden="true"><Icon name="check" />{#if doneLabel !== undefined}{doneLabel}{:else}{@render children?.()}{/if}</span>
			{:else}
				<span class="btn-layer btn-layer-ink" style:clip-path="inset(0 {(1 - fillProgress) * 100}% 0 0)" aria-hidden="true">{@render children?.()}</span>
			{/if}
		</span>
	{:else if labelled}
		<span class="btn-label" class:btn-label-icon={loneIcon} {@attach watchLabel}>{@render children?.()}</span>
	{:else}
		{@render children?.()}
	{/if}
	{#if keyHint}<span class="btn-shortcut" aria-hidden="true">{keyHint}</span>{/if}
	{#if counted}
		<span class="btn-count" aria-hidden="true">{countText}</span>
	{:else if dotted}
		<span class="btn-dot" aria-hidden="true"></span>
	{/if}
	{#if markText}<span class="btn-count-sr">{markText}</span>{/if}
</svelte:element>

<style>
	/* The canonical control: owns its variants/sizes/modifiers from theme tokens.
	   Svelte 5 scopes via :where() (zero added specificity), so feature-component
	   overrides keep winning by specificity. Nested icons take the size tier's
	   icon size. */
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		padding: var(--sp-2) var(--btn-px-md);
		min-height: var(--control-height-default);
		min-width: 0;
		max-width: 100%;
		border: var(--edge-width) solid var(--btn-edge);
		border-radius: var(--r-md);
		background: var(--btn-fill);
		box-shadow: var(--btn-shadow);
		color: var(--text);
		font-weight: var(--fw-semibold);
		font-size: var(--control-fs-md);
		line-height: var(--lh-none);
		transition:
			background var(--dur-fast) ease,
			border-color var(--dur-fast) ease,
			box-shadow var(--dur-fast) ease,
			color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			filter var(--dur-fast) ease,
			translate var(--dur-fast) var(--ease-out),
			scale var(--dur-release) var(--ease-spring-bounce);
		user-select: none;
		white-space: nowrap;
	}
	.btn-label {
		display: block;
		min-width: 0;
		margin-block: calc(-1 * var(--sp-0-5));
		padding-block: var(--sp-0-5);
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.btn-label > :global(:not(:last-child)),
	.btn-label > :global(.icon:first-child) {
		margin-inline-end: var(--sp-2);
	}
	.btn-label-icon > :global(.icon:first-child) {
		margin-inline-end: 0;
	}
	.btn-label > :global(.icon) {
		vertical-align: -0.125em;
	}
	/* Several elements (a title, a count) are a row laid out like the button itself, so one can shrink or push the
	   others to the end. Icons do not count: icon and text stay one line with an ellipsis. */
	.btn-label:has(> :global(:not(.icon) ~ :not(.icon))) {
		display: flex;
		flex: 1 1 auto;
		align-items: inherit;
		justify-content: inherit;
		gap: inherit;
	}
	.btn-label:has(> :global(:not(.icon) ~ :not(.icon))) > :global(*) {
		margin-inline-end: 0;
	}
	.btn:disabled {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
	.btn :global(.icon) {
		font-size: var(--control-icon-md);
	}
	@media (hover: hover) and (pointer: fine) {
		.btn:where(:hover:not(:disabled, [aria-disabled='true'])) {
			box-shadow: var(--btn-shadow-hover);
		}
	}
	.btn:focus-visible:not(.btn-link, .btn-icon-inline, .btn-ghost, [aria-pressed='true']) {
		box-shadow: var(--btn-shadow), var(--focus-glow);
	}
	.btn-primary:focus-visible:not(.btn-link, .btn-icon-inline, .btn-ghost, [aria-pressed='true']) {
		box-shadow: var(--btn-primary-shadow), var(--focus-glow);
	}
	@media (hover: hover) and (pointer: fine) {
		.btn:hover:focus-visible:not(:disabled, [aria-disabled='true']):not(.btn-link, .btn-icon-inline, .btn-ghost, [aria-pressed='true']) {
			box-shadow: var(--btn-shadow-hover), var(--focus-glow);
		}
		.btn-primary:hover:focus-visible:not(:disabled, [aria-disabled='true']):not(.btn-link, .btn-icon-inline, .btn-ghost, [aria-pressed='true']) {
			box-shadow: var(--btn-primary-shadow-hover), var(--focus-glow);
		}
	}
	/* Press: scale in over --dur-press, spring back over --dur-release. */
	.btn:active:not(:disabled, [aria-disabled='true'], .loading, .btn-link) {
		transition:
			background var(--dur-fast) ease,
			border-color var(--dur-fast) ease,
			box-shadow var(--dur-fast) ease,
			color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			filter var(--dur-fast) ease,
			translate var(--dur-fast) var(--ease-out),
			scale var(--dur-press) var(--ease-out);
		scale: var(--press-scale);
	}
	.btn-icon:active:not(:disabled, [aria-disabled='true'], .loading),
	.btn-box:active:not(:disabled, [aria-disabled='true'], .loading),
	.btn-square:active:not(:disabled, [aria-disabled='true'], .loading),
	.btn-icon-inline:active:not(:disabled, [aria-disabled='true'], .loading) {
		scale: var(--press-scale-sm);
	}
	.btn-primary {
		background: var(--btn-primary-fill);
		border-color: var(--btn-primary-edge);
		box-shadow: var(--btn-primary-shadow);
		color: var(--text-on-accent);
		font-weight: var(--fw-semibold);
	}
	@media (hover: hover) and (pointer: fine) {
		.btn-primary:where(:hover:not(:disabled, [aria-disabled='true'])) {
			box-shadow: var(--btn-primary-shadow-hover);
		}
	}
	.btn-danger {
		color: var(--danger);
		border-color: var(--danger-edge);
	}
	.btn-ghost {
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.btn-ghost:focus-visible:not(.btn-link, .btn-icon-inline, [aria-pressed='true']) {
		box-shadow: var(--focus-glow);
	}
	.btn-sm {
		min-height: var(--control-height-compact);
		padding: var(--sp-1) var(--btn-px-sm);
		font-size: var(--control-fs-sm);
	}
	.btn-sm :global(.icon) {
		font-size: var(--control-icon-sm);
	}
	.btn-lg {
		min-height: var(--control-height-large);
		padding: var(--sp-3) var(--btn-px-lg);
		font-size: var(--control-fs-lg);
	}
	.btn-lg :global(.icon) {
		font-size: var(--control-icon-lg);
	}
	.btn-xl {
		min-height: calc(var(--control-height-large) + var(--sp-2));
		padding: var(--sp-4) var(--sp-6);
		font-size: var(--fs-lg);
	}
	.btn-xl :global(.icon) {
		font-size: var(--icon-xl);
	}
	.btn-block {
		width: 100%;
	}
	.btn-grow {
		flex: 1 1 0;
	}
	/* Link-flavoured Button: keep button chrome, drop the anchor's default link
	   look, and make a disabled link truly inert. */
	a.btn {
		text-decoration: none;
	}
	a.btn[aria-disabled='true']:not(.btn-busy) {
		opacity: var(--disabled-opacity);
		pointer-events: none;
		cursor: not-allowed;
	}

	/* Semantic state tones: tint text + border, subtle fill on hover. Layered on
	   the neutral/ghost variant. */
	.btn-tone-accent {
		color: var(--accent);
		border-color: var(--accent-edge);
	}
	.btn-tone-success {
		color: var(--ok);
		border-color: var(--ok-edge);
	}
	.btn-tone-info {
		color: var(--info);
		border-color: var(--info-edge);
	}
	.btn-tone-warn {
		color: var(--warn);
		border-color: var(--warn-edge);
	}
	.btn-tone-danger {
		color: var(--danger);
		border-color: var(--danger-edge);
	}

	/* Icon-chip: larger square outlined tap target for header/toolbar actions.
	   Combines with a tone for tinted severity chips. */
	.btn-chip {
		min-height: var(--control-height-default);
		min-width: var(--control-height-default);
		height: var(--control-height-default);
		width: auto;
		padding: 0 var(--sp-2);
		gap: var(--sp-1);
		flex: none;
		border-radius: var(--r-md);
	}
	.btn-chip:has(> :global(svg):only-child) {
		width: var(--control-height-default);
		padding: 0;
	}

	/* Uniform-height control: icon buttons, inputs and action buttons that share a
	   toolbar/composer row line up exactly. */
	.btn-control {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		height: var(--control-height);
		min-height: var(--control-height);
		padding: 0 var(--control-px-md);
		border: var(--edge-width) solid var(--btn-edge);
		border-radius: var(--r-md);
		background: var(--btn-fill);
		color: var(--text);
		font-weight: var(--fw-semibold);
		font-size: var(--control-fs-md);
		line-height: var(--lh-none);
		white-space: nowrap;
		user-select: none;
	}
	.btn-control-sm {
		height: var(--control-height-compact);
		min-height: var(--control-height-compact);
	}
	.btn-control-md {
		height: var(--control-height-default);
		min-height: var(--control-height-default);
	}
	.btn-control-lg {
		height: var(--control-height-large);
		min-height: var(--control-height-large);
	}
	.btn-control:disabled {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
	/* .btn-control follows .btn-primary in source order and would otherwise paint
	   the primary action with the neutral --surface; restore the accent fill when
	   both are present. */
	.btn-control.btn-primary {
		background: var(--btn-primary-fill);
		border-color: var(--btn-primary-edge);
		color: var(--text-on-accent);
	}
	.btn-control.btn-tone-success {
		color: var(--ok);
		border-color: var(--ok-edge);
	}
	.btn-control.btn-danger,
	.btn-control.btn-tone-danger {
		color: var(--danger);
		border-color: var(--danger-edge);
	}
	/* A positive primary action uses success as its fill, not merely as the
	   neutral tint. This follows the control override so both heights match. */
	.btn-primary.btn-tone-success {
		background: var(--ok);
		border-color: var(--ok);
		color: var(--text-on-success);
	}
	/* A toned primary is filled with its tone under the canvas ink, like success and danger. */
	.btn-primary.btn-tone-accent {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--text-on-accent);
	}
	.btn-primary.btn-tone-info {
		background: var(--info);
		border-color: var(--info);
		color: var(--bg);
	}
	.btn-primary.btn-tone-warn {
		background: var(--warn);
		border-color: var(--warn);
		color: var(--bg);
	}
	/* A destructive primary action is filled with danger, like success above. */
	.btn-primary.btn-tone-danger {
		background: var(--danger);
		border-color: var(--danger);
		color: var(--text-on-danger);
	}

	.no-shrink {
		flex: none;
		align-self: flex-start;
	}
	.btn-pill {
		border-radius: var(--r-pill);
	}
	/* Link variant: no box, inherits the surrounding text size. Placed after the
	   size rules so their min-height doesn't reapply; a tone wins over --link. */
	.btn-link {
		min-height: auto;
		height: auto;
		padding: 0 var(--sp-1);
		border: none;
		background: none;
		box-shadow: none;
		border-radius: 0;
		font-size: inherit;
		line-height: var(--lh-none);
		color: var(--link);
	}
	.btn-link.btn-tone-accent {
		color: var(--accent);
	}
	.btn-link.btn-tone-success {
		color: var(--ok);
	}
	.btn-link.btn-tone-info {
		color: var(--info);
	}
	.btn-link.btn-tone-warn {
		color: var(--warn);
	}
	.btn-link.btn-tone-danger {
		color: var(--danger);
	}
	.btn-link:focus-visible {
		background: none;
		border: none;
		text-decoration: underline;
	}
	/* Icon-only buttons (IconButton). Square box = consistent --box-md tap target. */
	.btn-icon {
		min-height: var(--box-md);
		min-width: var(--box-md);
		padding: var(--sp-2);
	}
	/* `square`: side = the height contract in force (size tier or control). */
	.btn-square {
		width: var(--control-height-default);
		min-width: var(--control-height-default);
		padding: 0;
		flex: none;
	}
	.btn-square.btn-sm {
		width: var(--control-height-compact);
		min-width: var(--control-height-compact);
	}
	.btn-square.btn-lg {
		width: var(--control-height-large);
		min-width: var(--control-height-large);
		height: var(--control-height-large);
	}
	.btn-square.btn-xl {
		width: calc(var(--control-height-large) + var(--sp-2));
		min-width: calc(var(--control-height-large) + var(--sp-2));
		height: calc(var(--control-height-large) + var(--sp-2));
	}
	.btn-square.btn-control {
		width: var(--control-height);
		min-width: var(--control-height);
	}
	.btn-square.btn-control-sm {
		width: var(--control-height-compact);
		min-width: var(--control-height-compact);
	}
	.btn-square.btn-control-md {
		width: var(--control-height-default);
		min-width: var(--control-height-default);
	}
	.btn-square.btn-control-lg {
		width: var(--control-height-large);
		min-width: var(--control-height-large);
	}
	/* `box`: explicit square scale, wins over icon/chip/square/size sizing. */
	.btn-box {
		padding: 0;
		flex: none;
	}
	.btn-box-xs {
		width: var(--box-xs);
		min-width: var(--box-xs);
		height: var(--box-xs);
		min-height: var(--box-xs);
	}
	.btn-box-sm {
		width: var(--box-sm);
		min-width: var(--box-sm);
		height: var(--box-sm);
		min-height: var(--box-sm);
	}
	.btn-box-md {
		width: var(--box-md);
		min-width: var(--box-md);
		height: var(--box-md);
		min-height: var(--box-md);
	}
	.btn-box-lg {
		width: var(--box-lg);
		min-width: var(--box-lg);
		height: var(--box-lg);
		min-height: var(--box-lg);
	}
	.btn-icon-inline {
		min-height: 0;
		min-width: 0;
		padding: 0 var(--sp-1);
		border: none;
		background: none;
		color: var(--text-muted);
	}

	/* Label collapse: `[data-label]` children disappear below the threshold and
	   the button falls back to icon-only padding. */
	.btn-collapse-always :global([data-label]) {
		display: none;
	}
	.btn-collapse-always {
		padding: var(--sp-2);
		gap: 0;
	}
	@media (max-width: 39.999rem) {
		.btn-collapse-mobile :global([data-label]) {
			display: none;
		}
		.btn-collapse-mobile {
			padding: var(--sp-2);
			gap: 0;
		}
	}
	@container (max-width: 30rem) {
		.btn-collapse-container :global([data-label]) {
			display: none;
		}
		.btn-collapse-container {
			padding: var(--sp-2);
			gap: 0;
		}
	}

	/* Every pointer: inline icon and link buttons reach --hit-target. */
	.btn-icon-inline:not(.hit-compact),
	.btn-link:not(.hit-compact) {
		position: relative;
	}
	.btn-icon-inline:not(.hit-compact)::after {
		content: '';
		position: absolute;
		inset-block: var(--hit-slab-block);
		inset-inline-start: var(--hit-slab-inline);
		inset-inline-end: 0;
		animation: none;
		translate: none;
		rotate: none;
		scale: none;
	}
	.btn-link:not(.hit-compact)::before {
		content: '';
		position: absolute;
		inset-block: var(--hit-slab-block);
		inset-inline-start: var(--hit-slab-inline);
		inset-inline-end: 0;
		animation: none;
		translate: none;
		rotate: none;
		scale: none;
	}

	/* Coarse pointers: icon-only and square buttons carry an invisible slab that
	   extends the hit area towards --touch-target without changing layout. Buttons
	   already at or above the target keep their own box (inset never positive).
	   The slab is the centred target with its inline-end half cut off: inline-end
	   overflow counts towards the scrollable overflow of every scroll ancestor, and
	   in a row that half lies under the next sibling anyway. Growing further towards
	   the start would let each slab cover the previous sibling's centre. Text
	   buttons at size sm and link buttons take the same shape sized by
	   --touch-slab. */
	@media (pointer: coarse) {
		.btn-icon:not(.hit-compact),
		.btn-icon-inline:not(.hit-compact),
		.btn-box:not(.hit-compact),
		.btn-square:not(.hit-compact),
		.btn-chip:not(.hit-compact),
		.btn-stacked:not(.hit-compact) {
			position: relative;
		}
		.btn-icon:not(.hit-compact)::after,
		.btn-icon-inline:not(.hit-compact)::after,
		.btn-box:not(.hit-compact)::after,
		.btn-square:not(.hit-compact)::after,
		.btn-chip:not(.hit-compact)::after,
		.btn-stacked:not(.hit-compact)::after {
			content: '';
			position: absolute;
			inset-block: max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(var(--sp-3) / -2 - var(--edge-width)));
			inset-inline-start: max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(-1 * var(--sp-1)));
			inset-inline-end: 0;
			animation: none;
			translate: none;
			rotate: none;
			scale: none;
		}
		.btn-icon-inline:not(.hit-compact)::after {
			inset-block: max(min(0px, calc((100% - var(--touch-target)) / 2)), calc(var(--sp-3) / -2));
		}
		.btn-sm:not(.btn-icon, .btn-icon-inline, .btn-box, .btn-square, .btn-chip, .btn-stacked, .hit-compact) {
			position: relative;
		}
		.btn-sm:not(.btn-icon, .btn-icon-inline, .btn-box, .btn-square, .btn-chip, .btn-stacked, .hit-compact)::before {
			content: '';
			position: absolute;
			inset-block: var(--touch-slab-block-bordered);
			inset-inline-start: var(--touch-slab-inline);
			inset-inline-end: 0;
			animation: none;
			translate: none;
			rotate: none;
			scale: none;
		}
		.btn-link:not(.hit-compact) {
			position: relative;
		}
		.btn-link:not(.hit-compact)::before {
			content: '';
			position: absolute;
			inset-block: var(--touch-slab-block);
			inset-inline-start: var(--touch-slab-inline);
			inset-inline-end: 0;
			animation: none;
			translate: none;
			rotate: none;
			scale: none;
		}
	}

	/* Two-state (toggle) buttons — e.g. an IconButton with `pressed`. Reacts to
	   the native aria-pressed that flows through, so no extra class. */
	.btn[aria-pressed='true'] {
		color: var(--accent);
	}

	/* Stacked hotbar slot: glyph over a short label. Follows the size and
	   control rules so its own heights win at equal specificity. */
	.btn-stacked,
	.btn-stacked.btn-sm,
	.btn-stacked.btn-lg,
	.btn-stacked.btn-xl,
	.btn-stacked.btn-control {
		flex-direction: column;
		gap: var(--sp-1);
		height: auto;
		min-height: var(--control-height-large);
		min-width: var(--control-height-large);
		padding: var(--sp-1) var(--sp-2);
		font-size: var(--fs-xs);
	}
	.btn-stacked.btn-sm {
		min-height: var(--control-height-default);
		min-width: calc(var(--control-height-default) + var(--sp-1) + var(--sp-0-5));
		gap: var(--sp-0-5);
		padding: var(--sp-1);
		font-size: var(--fs-micro);
	}
	.btn-stacked.btn-lg,
	.btn-stacked.btn-xl {
		min-height: calc(var(--control-height-large) + var(--sp-2) + var(--sp-0-5));
		min-width: calc(var(--control-height-large) + var(--sp-2) + var(--sp-0-5));
		padding: var(--sp-2) var(--sp-3);
		font-size: var(--fs-sm);
	}
	.btn-glyph {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		line-height: var(--lh-none);
		font-size: var(--control-icon-md);
	}
	.btn-sm .btn-glyph {
		font-size: var(--control-icon-sm);
	}
	.btn-lg .btn-glyph {
		font-size: var(--control-icon-lg);
	}
	.btn-xl .btn-glyph {
		font-size: var(--icon-xl);
	}
	.btn-stacked .btn-glyph {
		font-size: var(--fs-lg);
	}
	.btn-stacked.btn-sm .btn-glyph {
		font-size: var(--fs-base);
	}
	.btn-stacked.btn-lg .btn-glyph,
	.btn-stacked.btn-xl .btn-glyph {
		font-size: var(--fs-xl);
	}
	.btn-stack-label {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.btn-stacked.btn-danger,
	.btn-stacked.btn-tone-danger {
		color: var(--danger);
		border-color: var(--danger);
	}
	.btn-stacked[aria-pressed='true'] {
		border-color: var(--accent);
		box-shadow: var(--ring-inset-accent);
	}

	/* Corner key hint: mirrors the count pill in the opposite corner, inside the box. */
	.btn-hinted {
		position: relative;
	}
	.btn-shortcut {
		position: absolute;
		top: var(--sp-0-5);
		left: var(--sp-1);
		font-family: var(--font-label);
		font-size: var(--fs-micro);
		font-weight: var(--fw-normal);
		color: var(--text-faint);
		line-height: var(--lh-none);
		pointer-events: none;
	}

	/* Loading: keep full opacity (it's busy, not disabled-looking) + a wait cursor,
	   and show a spinner in the current text color. */
	.btn.btn-busy {
		cursor: wait;
	}
	.btn.btn-busy:is(:disabled, [aria-disabled='true']) {
		opacity: 1;
	}
	.btn.loading:not(.btn-morph, .btn-fill) {
		position: relative;
	}
	.btn.loading:not(.btn-morph, .btn-fill) > :global(:not(.btn-spinner, .btn-count, .btn-dot, .btn-count-sr)) {
		opacity: 0;
	}
	.btn.loading:not(.btn-morph, .btn-fill) > .btn-spinner {
		position: absolute;
		inset: 0;
		margin: auto;
	}
	.btn-spinner {
		width: 0.9em;
		height: 0.9em;
		flex: none;
		border: 2px solid currentColor;
		border-top-color: transparent;
		border-radius: var(--r-pill);
		animation: btn-spin 0.6s linear infinite;
		transition: opacity var(--dur-fast) ease;
	}
	@starting-style {
		.btn-spinner {
			opacity: 0;
		}
	}
	@keyframes btn-spin {
		to {
			transform: rotate(360deg);
		}
	}

	/* Corner count: anchored to the top-right corner and pulled half outside it,
	   so the button keeps its own box and any size/variant/box carries one. */
	.btn-counted {
		position: relative;
	}
	.btn-count {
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
	.btn-sm .btn-count,
	.btn-link .btn-count,
	.btn-icon-inline .btn-count {
		min-width: 1rem;
		height: 1rem;
		padding: 0 var(--sp-0-5);
		font-size: var(--fs-xs);
	}
	/* The accent fill would swallow an accent pill: invert on primary. */
	.btn-primary .btn-count {
		background: var(--text-on-accent);
		color: var(--accent);
	}
	.btn-dot {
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
	.btn-primary .btn-dot {
		background: var(--text-on-accent);
	}
	.btn-count-sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Hover only on devices that have it: taps leave sticky hovers on touch. */
	@media (hover: hover) and (pointer: fine) {
		.btn:hover:not(:disabled, [aria-disabled='true']) {
			border-color: var(--accent);
			translate: 0 calc(-1 * var(--hover-lift));
		}
		.btn-primary:hover:not(:disabled, [aria-disabled='true']) {
			background-color: var(--btn-primary-fill-hover);
		}
		.btn-danger:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--danger-tint);
			color: var(--danger-text);
			border-color: var(--danger);
		}
		.btn-ghost:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--bg-elevated-2);
			border-color: transparent;
		}
		.btn-tone-accent:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--accent-tint);
			color: var(--accent-text);
			border-color: var(--accent);
		}
		.btn-tone-success:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--ok-tint);
			color: var(--ok-text);
			border-color: var(--ok);
		}
		.btn-tone-info:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--info-tint);
			color: var(--info-text);
			border-color: var(--info);
		}
		.btn-tone-warn:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--warn-tint);
			color: var(--warn-text);
			border-color: var(--warn);
		}
		.btn-tone-danger:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--danger-tint);
			color: var(--danger-text);
			border-color: var(--danger);
		}
		.btn-control:hover:not(:disabled, [aria-disabled='true']) {
			border-color: var(--accent);
		}
		.btn-control.btn-primary:hover:not(:disabled, [aria-disabled='true']) {
			border-color: var(--accent);
			background-color: var(--btn-primary-fill-hover);
		}
		.btn-control.btn-tone-success:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--ok-tint);
			color: var(--ok-text);
			border-color: var(--ok);
		}
		.btn-control.btn-danger:hover:not(:disabled, [aria-disabled='true']),
		.btn-control.btn-tone-danger:hover:not(:disabled, [aria-disabled='true']) {
			background: var(--danger-tint);
			color: var(--danger-text);
			border-color: var(--danger);
		}
		.btn-primary.btn-tone-success:hover:not(:disabled, [aria-disabled='true']) {
			background: color-mix(in oklab, var(--ok) 88%, oklch(from var(--text-on-success) clamp(0, (0.6 - l) * 1000, 1) 0 0));
			border-color: var(--ok);
			color: var(--text-on-success);
		}
		.btn-primary.btn-tone-accent:hover:not(:disabled, [aria-disabled='true']) {
			background: color-mix(in oklab, var(--accent) 88%, oklch(from var(--text-on-accent) clamp(0, (0.6 - l) * 1000, 1) 0 0));
			border-color: var(--accent);
			color: var(--text-on-accent);
		}
		.btn-primary.btn-tone-info:hover:not(:disabled, [aria-disabled='true']) {
			background: color-mix(in oklab, var(--info) 88%, oklch(from var(--bg) clamp(0, (0.6 - l) * 1000, 1) 0 0));
			border-color: var(--info);
			color: var(--bg);
		}
		.btn-primary.btn-tone-warn:hover:not(:disabled, [aria-disabled='true']) {
			background: color-mix(in oklab, var(--warn) 88%, oklch(from var(--bg) clamp(0, (0.6 - l) * 1000, 1) 0 0));
			border-color: var(--warn);
			color: var(--bg);
		}
		.btn-primary.btn-tone-danger:hover:not(:disabled, [aria-disabled='true']) {
			background: color-mix(in oklab, var(--danger) 88%, oklch(from var(--text-on-danger) clamp(0, (0.6 - l) * 1000, 1) 0 0));
			border-color: var(--danger);
			color: var(--text-on-danger);
		}
		.btn-link:hover:not(:disabled, [aria-disabled='true']) {
			background: none;
			border: none;
			translate: none;
			text-decoration: underline;
		}
		.btn-icon-inline:hover:not(:disabled, [aria-disabled='true']) {
			border: none;
			background: none;
			translate: none;
			color: var(--text);
		}
		.btn-icon-inline.hover-danger:hover:not(:disabled, [aria-disabled='true']) {
			color: var(--danger);
		}
	}
	/* Loading styles. `morph`: label, spinner and done check stack in one grid
	   cell so the width never changes. `fill`: a progress bar under the label,
	   the label recoloured where the bar has passed. */
	.btn-check {
		display: inline-flex;
		flex: none;
	}
	.btn .btn-check :global(.icon),
	.btn .btn-layer-done :global(.icon) {
		font-size: 0.9em;
	}
	.btn-layers {
		position: relative;
		display: grid;
		place-items: center;
		min-width: 0;
	}
	.btn-layer {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
		transition:
			opacity var(--dur-base) var(--ease-out),
			scale var(--dur-base) var(--ease-out),
			translate var(--dur-base) var(--ease-out);
	}
	.btn-layer-spin {
		width: 1em;
		height: 1em;
		border-radius: var(--r-pill);
		mask: radial-gradient(farthest-side, transparent calc(100% - 2px), black calc(100% - 1.5px));
		background: conic-gradient(from 0deg, transparent 0 30%, currentColor);
		opacity: 0;
		scale: 0.4;
	}
	.btn-layer-done {
		opacity: 0;
		translate: 0 0.5em;
	}
	.btn-morph.loading .btn-layer-label,
	.btn-morph.btn-done .btn-layer-label {
		opacity: 0;
		scale: 0.85;
	}
	.btn-morph.loading .btn-layer-spin {
		opacity: 1;
		scale: 1;
		animation: btn-spin 0.9s linear infinite;
	}
	.btn-morph.btn-done .btn-layer-done {
		opacity: 1;
		translate: none;
		transition-timing-function: var(--ease-spring-bounce);
		transition-duration: var(--dur-spring);
	}
	.btn-fill {
		position: relative;
		isolation: isolate;
		overflow: hidden;
	}
	.btn-fill-bar {
		position: absolute;
		inset: 0;
		z-index: 0;
		background: var(--accent);
		transform-origin: left;
		transition: scale var(--dur-slow) var(--ease-out);
		pointer-events: none;
	}
	.btn-fill.btn-primary .btn-fill-bar {
		background: var(--progress-on-accent);
	}
	.btn-fill .btn-layers {
		z-index: 1;
	}
	.btn-layer-ink {
		position: absolute;
		inset: 0;
		justify-content: center;
		color: var(--text-on-accent);
		transition: clip-path var(--dur-slow) var(--ease-out);
	}
	.btn-fill.btn-primary .btn-layer-ink {
		color: currentColor;
	}
	.btn-fill:not(.loading, .btn-done) .btn-fill-bar,
	.btn-fill:not(.loading, .btn-done) .btn-layer-ink {
		transition-duration: var(--dur-fast);
	}

	/* Ambient hover: an effect chosen by `data-fx-hover` on the nearest ancestor
	   that sets it (`smoke` when none does, `none` turns it off). Two layers under
	   the content run their loop only while hovered; keyboard focus holds a still
	   frame. Boxless buttons and a corner count (clipped by overflow) opt out. */
	@media (hover: hover) and (pointer: fine) {
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover]:not([data-fx-hover='none'])) *) {
			position: relative;
			isolation: isolate;
			overflow: hidden;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover]:not([data-fx-hover='none'])) *)::before,
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover]:not([data-fx-hover='none'])) *)::after {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			pointer-events: none;
			opacity: 0;
			transition: opacity var(--dur-fast) ease;
		}
		.btn:hover:not(:disabled, [aria-disabled='true'])::before,
		.btn:hover:not(:disabled, [aria-disabled='true'])::after,
		.btn:focus-visible::before,
		.btn:focus-visible::after {
			opacity: 1;
		}

		/* smoke: two soft puffs drift up and across the fill */
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *))::before,
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *))::after {
			inset: -60% -30%;
			translate: 0 15%;
			animation: fx-smoke 7s var(--ease-in-out) infinite alternate;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *))::after {
			translate: 0 -10%;
			animation: fx-smoke-b 9s var(--ease-in-out) infinite alternate;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *))::before {
			background:
				radial-gradient(40% 55% at 30% 60%, color-mix(in srgb, var(--accent) 26%, transparent), transparent 70%),
				radial-gradient(35% 45% at 70% 40%, color-mix(in srgb, var(--accent) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *))::after {
			background:
				radial-gradient(30% 40% at 55% 70%, color-mix(in srgb, var(--accent) 26%, transparent), transparent 70%),
				radial-gradient(25% 35% at 20% 30%, color-mix(in srgb, var(--accent) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-tone-success::before {
			background:
				radial-gradient(40% 55% at 30% 60%, color-mix(in srgb, var(--ok) 26%, transparent), transparent 70%),
				radial-gradient(35% 45% at 70% 40%, color-mix(in srgb, var(--ok) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-tone-success::after {
			background:
				radial-gradient(30% 40% at 55% 70%, color-mix(in srgb, var(--ok) 26%, transparent), transparent 70%),
				radial-gradient(25% 35% at 20% 30%, color-mix(in srgb, var(--ok) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-tone-info::before {
			background:
				radial-gradient(40% 55% at 30% 60%, color-mix(in srgb, var(--info) 26%, transparent), transparent 70%),
				radial-gradient(35% 45% at 70% 40%, color-mix(in srgb, var(--info) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-tone-info::after {
			background:
				radial-gradient(30% 40% at 55% 70%, color-mix(in srgb, var(--info) 26%, transparent), transparent 70%),
				radial-gradient(25% 35% at 20% 30%, color-mix(in srgb, var(--info) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-tone-warn::before {
			background:
				radial-gradient(40% 55% at 30% 60%, color-mix(in srgb, var(--warn) 26%, transparent), transparent 70%),
				radial-gradient(35% 45% at 70% 40%, color-mix(in srgb, var(--warn) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-tone-warn::after {
			background:
				radial-gradient(30% 40% at 55% 70%, color-mix(in srgb, var(--warn) 26%, transparent), transparent 70%),
				radial-gradient(25% 35% at 20% 30%, color-mix(in srgb, var(--warn) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)):is(.btn-danger, .btn-tone-danger)::before {
			background:
				radial-gradient(40% 55% at 30% 60%, color-mix(in srgb, var(--danger) 26%, transparent), transparent 70%),
				radial-gradient(35% 45% at 70% 40%, color-mix(in srgb, var(--danger) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)):is(.btn-danger, .btn-tone-danger)::after {
			background:
				radial-gradient(30% 40% at 55% 70%, color-mix(in srgb, var(--danger) 26%, transparent), transparent 70%),
				radial-gradient(25% 35% at 20% 30%, color-mix(in srgb, var(--danger) 26%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-primary::before {
			background:
				radial-gradient(40% 55% at 30% 60%, color-mix(in srgb, var(--text-on-accent) 16%, transparent), transparent 70%),
				radial-gradient(35% 45% at 70% 40%, color-mix(in srgb, var(--text-on-accent) 16%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:not(:global([data-fx-hover]) *), :global([data-fx-hover='smoke']) *):where(:not(:global([data-fx-hover='smoke'] [data-fx-hover]:not([data-fx-hover='smoke'])) *)).btn-primary::after {
			background:
				radial-gradient(30% 40% at 55% 70%, color-mix(in srgb, var(--text-on-accent) 16%, transparent), transparent 70%),
				radial-gradient(25% 35% at 20% 30%, color-mix(in srgb, var(--text-on-accent) 16%, transparent), transparent 70%);
		}

		/* ember: a warm glow breathes at the bottom edge, sparks rise; press sinks 1px */
		.btn:where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *)):active:not(:disabled, [aria-disabled='true'], .loading, .btn-link) {
			translate: 0 calc(var(--shift-xs) / 2 - var(--hover-lift));
		}
		.btn:where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *)):where(:not(.btn-icon, .btn-box, .btn-square, .btn-icon-inline)):active:not(:disabled, [aria-disabled='true'], .loading, .btn-link) {
			scale: var(--press-scale-lg);
		}
		.btn:where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *)):active:not(:disabled, [aria-disabled='true'], .loading, .btn-link):not(.btn-stacked[aria-pressed='true']) {
			box-shadow: none;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *))::before {
			transform-origin: 50% 100%;
			animation: fx-ember 2.4s var(--ease-in-out) infinite;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *))::after {
			inset: 0 0 -100% 0;
			animation: fx-sparks 3.2s linear infinite;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *))::before {
			background: radial-gradient(70% 90% at 50% 115%, color-mix(in srgb, color-mix(in srgb, var(--warn) 55%, var(--accent)) 55%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *))::after {
			background:
				radial-gradient(circle at 18% 62%, color-mix(in srgb, var(--warn) 55%, var(--accent)) 0 1px, transparent 1.6px),
				radial-gradient(circle at 36% 88%, color-mix(in srgb, var(--warn) 55%, var(--accent)) 0 1.3px, transparent 1.9px),
				radial-gradient(circle at 52% 70%, color-mix(in srgb, var(--warn) 55%, var(--accent)) 0 0.9px, transparent 1.5px),
				radial-gradient(circle at 70% 94%, color-mix(in srgb, var(--warn) 55%, var(--accent)) 0 1.2px, transparent 1.8px),
				radial-gradient(circle at 84% 58%, color-mix(in srgb, var(--warn) 55%, var(--accent)) 0 1px, transparent 1.6px),
				radial-gradient(circle at 92% 80%, color-mix(in srgb, var(--warn) 55%, var(--accent)) 0 0.8px, transparent 1.4px);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *)).btn-primary::before {
			background: radial-gradient(70% 90% at 50% 115%, color-mix(in srgb, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 55%, transparent), transparent 70%);
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='ember']) *):where(:not(:global([data-fx-hover='ember'] [data-fx-hover]:not([data-fx-hover='ember'])) *)).btn-primary::after {
			background:
				radial-gradient(circle at 18% 62%, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 0 1px, transparent 1.6px),
				radial-gradient(circle at 36% 88%, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 0 1.3px, transparent 1.9px),
				radial-gradient(circle at 52% 70%, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 0 0.9px, transparent 1.5px),
				radial-gradient(circle at 70% 94%, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 0 1.2px, transparent 1.8px),
				radial-gradient(circle at 84% 58%, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 0 1px, transparent 1.6px),
				radial-gradient(circle at 92% 80%, color-mix(in srgb, var(--warn) 70%, var(--text-on-accent)) 0 0.8px, transparent 1.4px);
		}

		/* aurora: accent, info and success flow through the fill in two crossing layers */
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *))::before,
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *))::after {
			inset: 0 auto 0 0;
			width: 300%;
			background-size: 33.3334% 100%;
			mask-image: radial-gradient(120% 110% at 50% -10%, black 40%, transparent 100%);
			translate: -33.3334% 0;
			animation: fx-aurora 7s linear infinite;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *))::after {
			mask-image: radial-gradient(120% 110% at 50% 110%, black 30%, transparent 100%);
			translate: -66.6667% 0;
			animation: fx-aurora-back 11s linear infinite;
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *))::before {
			background-image: linear-gradient(90deg, color-mix(in srgb, var(--accent) 34%, transparent), color-mix(in srgb, var(--info) 30%, transparent), color-mix(in srgb, var(--ok) 30%, transparent), color-mix(in srgb, var(--accent) 34%, transparent));
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *))::after {
			background-image: linear-gradient(90deg, color-mix(in srgb, var(--ok) 30%, transparent), color-mix(in srgb, var(--accent) 34%, transparent), color-mix(in srgb, var(--info) 30%, transparent), color-mix(in srgb, var(--ok) 30%, transparent));
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *)).btn-primary::before {
			background-image: linear-gradient(90deg, color-mix(in srgb, var(--text-on-accent) 18%, transparent), color-mix(in srgb, var(--info) 45%, transparent), color-mix(in srgb, var(--ok) 40%, transparent), color-mix(in srgb, var(--text-on-accent) 18%, transparent));
		}
		.btn:where(:not(.btn-link, .btn-icon-inline, .btn-counted)):where(:global([data-fx-hover='aurora']) *):where(:not(:global([data-fx-hover='aurora'] [data-fx-hover]:not([data-fx-hover='aurora'])) *)).btn-primary::after {
			background-image: linear-gradient(90deg, color-mix(in srgb, var(--ok) 40%, transparent), color-mix(in srgb, var(--text-on-accent) 18%, transparent), color-mix(in srgb, var(--info) 45%, transparent), color-mix(in srgb, var(--ok) 40%, transparent));
		}
		.btn:not(:hover)::before,
		.btn:not(:hover)::after,
		.btn:disabled::before,
		.btn:disabled::after {
			animation-play-state: paused;
		}
	}
	@keyframes fx-smoke {
		from {
			translate: -14% 22%;
			rotate: -4deg;
		}
		to {
			translate: 12% -20%;
			rotate: 5deg;
		}
	}
	@keyframes fx-smoke-b {
		from {
			translate: 10% 18%;
			rotate: 3deg;
		}
		to {
			translate: -12% -22%;
			rotate: -5deg;
		}
	}
	@keyframes fx-ember {
		0%,
		100% {
			scale: 1 1;
		}
		50% {
			scale: 1.12 1.25;
		}
	}
	@keyframes fx-sparks {
		from {
			translate: 0 0;
		}
		to {
			translate: 0 -100%;
		}
	}
	@keyframes fx-aurora {
		from {
			translate: -33.3334% 0;
		}
		to {
			translate: 0 0;
		}
	}
	@keyframes fx-aurora-back {
		from {
			translate: -33.3334% 0;
		}
		to {
			translate: -66.6667% 0;
		}
	}
</style>
