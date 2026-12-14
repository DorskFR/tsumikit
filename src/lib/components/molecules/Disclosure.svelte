<script lang="ts" module>
	export type DisclosureChevron = 'start' | 'end' | false;
	export type DisclosureSize = 'default' | 'compact';
	export interface DisclosureHeaderContext {
		open: boolean;
	}
</script>

<script lang="ts">
	// Single collapsible: a native <button aria-expanded aria-controls> (so Enter
	// and Space activate it without a keydown handler) toggling a panel.
	// `open` is bindable; an unbound `open` plus `onchange` gives controlled mode.
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import { playSound } from '#lib/sound.js';

	let {
		open = $bindable(false),
		header,
		children,
		chevron = 'end',
		size = 'default',
		flush = false,
		id,
		onchange,
		disabled = false,
		lazy = false,
		region = false,
		sound = true,
		class: klass = '',
		style: styleProp = '',
		buttonClass = '',
		panelClass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();

	type Own = {
		open?: boolean;
		/** Rich header content; receives the live open state. */
		header: Snippet<[DisclosureHeaderContext]>;
		children: Snippet;
		/** Chevron placement; `false` hides it. */
		chevron?: DisclosureChevron;
		/** Header/panel density. `compact` shrinks both to `--fs-xs` and tighter
		 *  padding for strip rows. */
		size?: DisclosureSize;
		/** Drop the padding around the header and the panel, so both line up with
		 *  the surrounding content. */
		flush?: boolean;
		/** Base for the button/panel ids the ARIA wiring uses. */
		id?: string;
		onchange?: (open: boolean) => void;
		disabled?: boolean;
		/** Render the panel content only once first opened, then keep it.
		 *  Closed content is then absent from SSR output and find-in-page. */
		lazy?: boolean;
		/** Expose the panel as a labelled `region` landmark. Keep it for a few
		 *  large panels; a stack of small ones would flood the landmark list. */
		region?: boolean;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		class?: string;
		style?: string;
		buttonClass?: string;
		panelClass?: string;
	};

	const uid = $props.id();
	const baseId = $derived(id ?? `disclosure-${uid}`);
	const buttonId = $derived(`${baseId}-button`);
	const panelId = $derived(`${baseId}-panel`);
	let opened = false;
	const rendered = $derived(!lazy || (opened ||= open));

	function toggle() {
		open = !open;
		playSound(open ? 'open' : 'close', sound);
		onchange?.(open);
	}

	function reveal() {
		if (open) return;
		open = true;
		onchange?.(open);
	}
</script>

<div
	{...rest}
	class="disclosure {klass}"
	class:disclosure--open={open}
	class:disclosure--compact={size === 'compact'}
	class:disclosure--flush={flush}
	style={styleProp}
	data-tsu="Disclosure"
>
	<!-- tsumikit-lint-ignore no-raw-control -- the whole header row is the disclosure control -->
	<button
		type="button"
		id={buttonId}
		class="disclosure__button {buttonClass}"
		aria-expanded={open}
		aria-controls={panelId}
		{disabled}
		onclick={toggle}
	>
		{#if chevron === 'start'}
			<span class="disclosure__chevron"><Icon name="chevron-down" /></span>
		{/if}
		<span class="disclosure__header">{@render header({ open })}</span>
		{#if chevron === 'end'}
			<span class="disclosure__chevron"><Icon name="chevron-down" /></span>
		{/if}
	</button>
	<div
		id={panelId}
		class="disclosure__panel {panelClass}"
		role={region ? 'region' : undefined}
		aria-labelledby={region ? buttonId : undefined}
		hidden={open ? false : rendered ? 'until-found' : true}
		onbeforematch={reveal}
	>
		<div class="disclosure__body">
			{#if rendered}{@render children()}{/if}
		</div>
	</div>
</div>

<style>
	.disclosure {
		display: block;
	}
	.disclosure__button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-2);
		width: 100%;
		padding: var(--sp-3) var(--sp-4);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: var(--fw-semibold);
		font-size: var(--fs-sm);
		overflow: hidden;
		text-align: start;
		text-overflow: ellipsis;
		cursor: pointer;
		user-select: none;
	}
	@media (hover: hover) and (pointer: fine) {
		.disclosure__button:hover:not(:disabled) {
			background: var(--bg-elevated-2);
		}
	}
	.disclosure__button:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.disclosure__button:disabled {
		cursor: not-allowed;
		opacity: var(--disabled-opacity);
	}
	.disclosure__header {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		flex: 1 1 auto;
		overflow: hidden;
		white-space: nowrap;
	}
	.disclosure__header > :global(*) {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.disclosure__header > :global(:is([data-tsu='Dot'], [data-tsu='Icon'], svg)) {
		flex: none;
		overflow: visible;
	}
	.disclosure__chevron {
		display: inline-flex;
		flex: none;
		color: var(--text-muted);
		transition: rotate var(--dur-base) var(--ease-out);
	}
	.disclosure--open .disclosure__chevron {
		rotate: 180deg;
	}
	.disclosure__panel {
		font-size: var(--fs-sm);
		color: var(--text-muted);
		transition:
			opacity var(--dur-base) var(--ease-out),
			translate var(--dur-base) var(--ease-out);
	}
	.disclosure__body {
		padding: 0 var(--sp-4) var(--sp-4);
		text-wrap: pretty;
	}
	@starting-style {
		.disclosure__panel:not([hidden]) {
			opacity: 0;
			translate: 0 calc(-1 * var(--shift-xs));
		}
	}
	.disclosure--compact .disclosure__button {
		padding: var(--sp-1) var(--sp-2);
		font-size: var(--fs-xs);
	}
	.disclosure--compact .disclosure__panel {
		font-size: var(--fs-xs);
	}
	.disclosure--compact .disclosure__body {
		padding: 0 var(--sp-2) var(--sp-2);
	}
	.disclosure--flush .disclosure__button,
	.disclosure--flush .disclosure__body {
		padding: 0;
	}
	@media (pointer: coarse) {
		.disclosure__button {
			min-height: var(--touch-target);
		}
	}
	.disclosure__panel[hidden]:not([hidden='until-found']) {
		display: none;
	}
</style>
