<script lang="ts">
	// One control, two segments: a primary action and a narrow caret that opens
	// a Menu. Both segments keep their own hover/active/focus, and the caret
	// carries the popup semantics. The segments are the stock Button and Menu
	// triggers, fused by descendant selectors from this root.
	import type { ControlSize } from '#lib/size.js';
	import { controlTier, getControlSizeContext } from '#lib/size-context.js';
	import type { ComponentProps, Snippet } from 'svelte';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Button from '#lib/components/atoms/Button.svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import Menu, { type MenuItem } from '#lib/components/molecules/Menu.svelte';

	type MenuProps = ComponentProps<typeof Menu>;

	type Own = {
		/** `ghost` keeps an idle action quiet (no fill, no edge) until it becomes the primary. */
		variant?: 'default' | 'primary' | 'ghost' | 'danger';
		size?: ControlSize;
		/** Uniform toolbar/composer control height; follows a sized `Cluster`. */
		control?: boolean;
		/** `half` narrows the caret to half the control height so it reads as
		 *  secondary to the primary action. */
		caret?: 'square' | 'half';
		/** Disables both segments. */
		disabled?: boolean;
		/** Disables the caret only; the primary action keeps working. */
		menuDisabled?: boolean;
		/** Accessible name of the caret ("More send options"). */
		label: string;
		items: MenuItem[];
		placement?: MenuProps['placement'];
		/** Custom trailing content for items that carry a `tag`. */
		tag?: MenuProps['tag'];
		panelClass?: string;
		panelStyle?: MenuProps['panelStyle'];
		/** Attributes for the primary segment itself — `title`,
		 *  `aria-describedby`, `data-*`. Rest props stay on the root box, which is
		 *  where a layout class or `data-journey` for the pair belongs. */
		primaryProps?: Omit<HTMLButtonAttributes, 'class'> & { class?: string };
		gap?: number;
		/** Bindable open state of the menu. */
		open?: boolean;
		onopen?: () => void;
		onclose?: () => void;
		/** `type` of the primary action, for a submit inside a form. */
		type?: 'button' | 'submit';
		/** Busy primary action: spinner, blocks clicks, `aria-busy`. */
		loading?: boolean;
		/** Handler of the primary action. */
		onclick?: (e: MouseEvent) => void;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		class?: string;
		style?: string;
		/** Content of the primary action. */
		children: Snippet;
	};

	let {
		variant = 'default',
		size: sizeProp,
		control = false,
		caret = 'square',
		disabled = false,
		menuDisabled = false,
		label,
		items,
		placement = 'bottom-end',
		tag,
		panelClass,
		panelStyle,
		primaryProps,
		gap,
		open = $bindable(false),
		onopen,
		onclose,
		type = 'button',
		loading = false,
		onclick,
		sound = true,
		class: klass = '',
		style: styleProp = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();

	const HEIGHT: Record<ControlSize, string> = {
		sm: 'var(--control-height-compact)',
		md: 'var(--control-height-default)',
		lg: 'var(--control-height-large)',
	};
	const size = $derived(sizeProp ?? 'md');
	const sizeContext = getControlSizeContext();
	const tier = $derived(controlTier(control, sizeProp, sizeContext));
	const height = $derived(control ? (tier ? HEIGHT[tier] : 'var(--control-height)') : HEIGHT[size]);
	const caretDisabled = $derived(disabled || menuDisabled);

	function onPrimaryKeydown(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' || caretDisabled) return;
		e.preventDefault();
		open = true;
	}
</script>

<div
	{...rest}
	data-tsu="SplitButton"
	class="split {klass}"
	class:split-primary={variant === 'primary'}
	class:split-half={caret === 'half'}
	class:split-sm={size === 'sm'}
	class:split-lg={size === 'lg'}
	style={styleProp}
>
	<span class="split-main">
		<Button
			{...primaryProps}
			{variant}
			size={sizeProp}
			{control}
			{type}
			{loading}
			{disabled}
			{sound}
			block
			{onclick}
			onkeydown={onPrimaryKeydown}
		>
			{@render children()}
		</Button>
	</span>
	<span class="split-caret" style:width={caret === 'half' ? `calc(${height} / 2)` : height}>
		<Menu
			{label}
			{items}
			{placement}
			{tag}
			{panelClass}
			{panelStyle}
			{gap}
			{variant}
			size={sizeProp}
			{control}
			block
			disabled={caretDisabled}
			bind:open
			{onopen}
			{onclose}
		>
			{#snippet trigger()}<span class="caret-glyph"><Icon name="chevron-down" /></span>{/snippet}
		</Menu>
	</span>
</div>

<style>
	.split {
		display: inline-flex;
		align-items: stretch;
		vertical-align: middle;
	}
	.split-main {
		display: flex;
		position: relative;
	}
	.split .split-main :global(.btn) {
		border-radius: var(--r-md) 0 0 var(--r-md);
	}
	/* The caret is as wide as the control is tall and drops its inline-start
	   edge: the primary's edge is the single divider. */
	.split-caret {
		display: flex;
		position: relative;
		flex: none;
	}
	.split .split-caret :global(.pop-trigger) {
		border-radius: 0 var(--r-md) var(--r-md) 0;
		border-inline-start-width: 0;
		padding: 0;
	}
	.caret-glyph {
		display: inline-flex;
		align-items: center;
		font-size: var(--control-icon-md);
	}
	.split-sm .caret-glyph {
		font-size: var(--control-icon-sm);
	}
	.split-lg .caret-glyph {
		font-size: var(--control-icon-lg);
	}
	/* Coarse pointers: the narrow caret keeps a 24px hit box without changing its drawn width. */
	@media (pointer: coarse) {
		.split-half .split-caret {
			min-width: var(--box-xs);
		}
		.split .split-caret :global(.pop-trigger)::after {
			inset-inline-start: 0;
		}
	}
	/* The hovered or focused segment paints above its neighbour, so its
	   focus ring is not covered by the other segment. */
	.split-main:focus-within,
	.split-caret:focus-within {
		z-index: 1;
	}
	@media (hover: hover) and (pointer: fine) {
		.split-main:hover,
		.split-caret:hover {
			z-index: 1;
		}
	}
	/* On a filled primary the borders match the fill; paint the divider in the
	   on-accent foreground instead. */
	.split-primary .split-caret::before {
		content: '';
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		width: 1px;
		background: var(--text-on-accent);
		opacity: 0.35;
		pointer-events: none;
		z-index: 2;
	}
</style>
