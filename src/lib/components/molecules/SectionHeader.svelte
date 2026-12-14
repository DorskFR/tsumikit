<script lang="ts">
	import { canonicalTone, type Tone } from '#lib/tone.js';
	// Section / group header: heading + optional subtitle, icon, count, hue
	// swatch and right-aligned actions on one wrapping row. `divider` underlines
	// it, `sticky` pins it under the app header and publishes its height as
	// `--section-header-h` on the parent so sibling sticky content can offset
	// itself. `collapsible` puts a disclosure button inside the heading that
	// toggles the `children` block beneath. `variant="group"` is the
	// non-wrapping list-group row: `lead` · title · count · flexible rule · actions.
	import type { Snippet } from 'svelte';
	import Heading from '../atoms/Heading.svelte';
	import Icon, { type IconName } from '../atoms/Icon.svelte';
	import Text from '../atoms/Text.svelte';

	type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

	let {
		title,
		label,
		variant = 'default',
		lead,
		level = 2,
		size,
		subtitle,
		icon,
		count,
		tone = 'neutral',
		hue,
		uppercase = false,
		divider = false,
		sticky = false,
		collapsible = false,
		open = $bindable(true),
		onchange,
		lazy = false,
		class: klass = '',
		actions,
		children,
		...rest
	}: {
		title?: string;
		/** Alias for `title`. */
		label?: string;
		variant?: 'default' | 'group';
		/** Leading content before the title (status dot, badge); group rows. */
		lead?: Snippet;
		level?: 1 | 2 | 3 | 4;
		size?: Size;
		subtitle?: string;
		icon?: IconName;
		count?: number | string;
		tone?: Tone;
		/** Hue (0–360) rendered as a small swatch chip before the title. */
		hue?: number;
		uppercase?: boolean;
		divider?: boolean;
		sticky?: boolean;
		collapsible?: boolean;
		open?: boolean;
		onchange?: (open: boolean) => void;
		/** Render collapsible content only once first opened, then keep it.
		 *  Closed content is then absent from SSR output and find-in-page. */
		lazy?: boolean;
		class?: string;
		actions?: Snippet;
		children?: Snippet;
		[key: string]: unknown;
	} = $props();

	const text = $derived(title ?? label ?? '');
	const id = $props.id();
	const panelId = `${id}-panel`;
	let el = $state<HTMLElement>();
	let height = $state(0);
	let opened = false;
	const rendered = $derived(!collapsible || !lazy || (opened ||= open));

	function setOpen(next: boolean) {
		if (open === next) return;
		open = next;
		onchange?.(open);
	}

	$effect(() => {
		const parent = el?.parentElement;
		if (!parent) return;
		if (sticky) parent.style.setProperty('--section-header-h', `${height}px`);
		else parent.style.removeProperty('--section-header-h');
		return () => parent.style.removeProperty('--section-header-h');
	});
</script>

<div
	bind:this={el}
	bind:offsetHeight={height}
	data-tsu="SectionHeader"
	class="section-header sh-{canonicalTone(tone)} {klass}"
	class:sh-divider={divider}
	class:sh-group={variant === 'group'}
	class:sh-sticky={sticky}
	class:sh-uppercase={uppercase}
	class:sh-open={open}
	class:sh-collapsible={collapsible}
	{...rest}
>
	<div class="sh-row">
		{#if collapsible}
			<span class="sh-head">{@render head()}</span>
		{:else}
			{@render head()}
		{/if}
		{#if subtitle}
			<Text variant="caption" class="sh-subtitle">{subtitle}</Text>
		{/if}
		{#if variant === 'group'}
			<span class="sh-rule" aria-hidden="true"></span>
		{/if}
		{#if actions}
			<div class="sh-actions">{@render actions()}</div>
		{/if}
	</div>
	{#if children}
		<div
			class="sh-panel"
			id={panelId}
			hidden={!collapsible || open ? undefined : rendered ? 'until-found' : true}
			onbeforematch={collapsible ? () => setOpen(true) : undefined}
		>
			<div class="sh-body">
				{#if rendered}{@render children()}{/if}
			</div>
		</div>
	{/if}
</div>

{#snippet head()}
	{#if lead}
		<span class="sh-lead">{@render lead()}</span>
	{/if}
	{#if hue !== undefined}
		<span class="sh-swatch" style:background="hsl({hue} 70% 55%)" data-tsu-data="color" aria-hidden="true"></span>
	{/if}
	{#if collapsible}
		<Heading {level} {size} class="sh-title">
			<!-- tsumikit-lint-ignore no-raw-control -- the heading text itself is the collapse toggle -->
			<button
				type="button"
				class="sh-toggle"
				aria-expanded={open}
				aria-controls={children ? panelId : undefined}
				onclick={() => setOpen(!open)}
			>
				<Icon name="chevron-right" class="sh-chevron" />
				{#if icon}
					<span class="sh-icon" aria-hidden="true"><Icon name={icon} /></span>
				{/if}
				<span class="sh-label" title={text}>{text}</span>
			</button>
		</Heading>
	{:else}
		{#if icon}
			<span class="sh-icon" aria-hidden="true"><Icon name={icon} /></span>
		{/if}
		<Heading {level} {size} class="sh-title">{text}</Heading>
	{/if}
	{#if count !== undefined}
		<Text tone="muted" weight="normal" numeric class="sh-count">{count}</Text>
	{/if}
{/snippet}

<style>
	.sh-row {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		flex-wrap: wrap;
		min-width: 0;
	}
	.sh-divider > .sh-row {
		padding-bottom: var(--sp-2);
		border-bottom: var(--edge-width) solid var(--surface-edge);
	}
	.sh-group > .sh-row {
		flex-wrap: nowrap;
		gap: var(--sp-2);
	}
	.sh-lead {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		flex: none;
	}
	.sh-rule {
		flex: 1 1 auto;
		min-width: var(--sp-4);
		height: 1px;
		background: var(--border);
	}
	.sh-group .sh-actions {
		flex: none;
		flex-wrap: nowrap;
		margin-inline-start: 0;
	}
	.sh-sticky {
		position: sticky;
		top: var(--sticky-offset, var(--header-h));
		z-index: 1;
		background: var(--bg);
	}
	.section-header :global(.sh-title) {
		color: var(--text);
		min-width: 0;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	.sh-group :global(.sh-title) {
		overflow: hidden;
		overflow-wrap: normal;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sh-ok :global(.sh-title) {
		color: var(--ok-text);
	}
	.sh-warn :global(.sh-title) {
		color: var(--warn-text);
	}
	.sh-danger :global(.sh-title) {
		color: var(--danger-text);
	}
	.sh-info :global(.sh-title) {
		color: var(--info-text);
	}
	.sh-accent :global(.sh-title) {
		color: var(--accent-text);
	}
	.sh-uppercase :global(.sh-title) {
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.sh-ok.sh-uppercase :global(.sh-title) {
		color: var(--ok-text);
	}
	.sh-warn.sh-uppercase :global(.sh-title) {
		color: var(--warn-text);
	}
	.sh-danger.sh-uppercase :global(.sh-title) {
		color: var(--danger-text);
	}
	.sh-info.sh-uppercase :global(.sh-title) {
		color: var(--info-text);
	}
	.sh-icon {
		display: inline-flex;
		flex: none;
		color: var(--text);
		line-height: var(--lh-none);
	}
	.sh-ok .sh-icon {
		color: var(--ok-text);
	}
	.sh-warn .sh-icon {
		color: var(--warn-text);
	}
	.sh-danger .sh-icon {
		color: var(--danger-text);
	}
	.sh-info .sh-icon {
		color: var(--info-text);
	}
	.sh-accent .sh-icon {
		color: var(--accent-text);
	}
	.sh-swatch {
		flex: none;
		width: 0.625rem;
		height: 0.625rem;
		box-sizing: border-box;
		border: var(--edge-width) solid var(--border-strong);
		border-radius: var(--r-sm);
	}
	.section-header :global(.sh-subtitle) {
		flex: 1 1 auto;
		min-width: 0;
	}
	.sh-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		margin-inline-start: auto;
	}
	.sh-head {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		max-width: 100%;
	}
	.sh-head :global(.sh-count) {
		flex: none;
	}
	.sh-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sh-toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		text-transform: inherit;
		letter-spacing: inherit;
		color: inherit;
		max-width: 100%;
		overflow: hidden;
		text-align: start;
		text-overflow: ellipsis;
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	@media (pointer: coarse) {
		.sh-toggle {
			min-height: var(--touch-target);
		}
	}
	.sh-toggle:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	.section-header :global(.sh-chevron) {
		flex: none;
		color: var(--text-muted);
		transition: rotate var(--dur-base) var(--ease-out);
	}
	.sh-open :global(.sh-chevron) {
		rotate: 90deg;
	}
	.sh-panel {
		transition:
			opacity var(--dur-base) var(--ease-out),
			translate var(--dur-base) var(--ease-out);
	}
	.sh-body {
		padding-top: var(--sp-3);
	}
	@starting-style {
		.sh-collapsible.sh-open .sh-panel {
			opacity: 0;
			translate: 0 calc(-1 * var(--shift-xs));
		}
	}
</style>
