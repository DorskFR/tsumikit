<script lang="ts">
	import { canonicalTone, type Tone } from '#lib/tone.js';
	// Empty / placeholder state — the "nothing here yet" panel every unworked
	// settings section, empty list, and zero-result table reaches for. Centered
	// stack of:
	//   • a tinted icon chip (when `icon`/`iconChildren` is set)
	//   • a title
	//   • a muted, max-width-limited description
	//   • an optional action area (slot via `action`, or a built-in button when
	//     `actionLabel`+`onAction` are passed)
	// Everything is token-driven. `size` picks the layout: `default`, `compact`
	// (tighter spacing), or `inline` (a single muted line). `loading` marks the
	// root busy at once and swaps the chip for a spinner once `pending()` lets it.
	import type { Snippet } from 'svelte';
	import { pending } from '#lib/pending.svelte.js';
	import Button from '../atoms/Button.svelte';
	import Icon, { type IconName } from '../atoms/Icon.svelte';
	import Spinner from '../atoms/Spinner.svelte';

	let {
		title,
		description,
		icon,
		// Tints the icon chip with a semantic hue; `neutral` is a quiet grey.
		tone = 'accent',
		// Built-in primary action button. Provide both to render it; for anything
		// richer (multiple buttons, links) use the `action` snippet instead.
		actionLabel,
		onAction,
		compact = false,
		size,
		loading = false,
		loadingDelay,
		loadingMin,
		class: klass = '',
		// Raw SVG markup for a custom glyph — passed straight to `Icon`.
		iconChildren,
		// Custom action area (overrides the built-in button when present).
		action,
		...rest
	}: {
		title?: string;
		description?: string | Snippet;
		icon?: IconName;
		tone?: Tone;
		actionLabel?: string;
		onAction?: () => void;
		/** @deprecated use `size="compact"`; `size` wins when both are set. */
		compact?: boolean;
		size?: 'inline' | 'compact' | 'default';
		loading?: boolean;
		/** Show delay / minimum visible time for the spinner (ms); 0 follows `loading` at once. */
		loadingDelay?: number;
		loadingMin?: number;
		class?: string;
		iconChildren?: Snippet;
		action?: Snippet;
		[key: string]: unknown;
	} = $props();

	const sz = $derived(size ?? (compact ? 'compact' : 'default'));
	const spin = pending(() => loading, () => ({ delay: loadingDelay, min: loadingMin }));
</script>

<div
	class="empty empty-{canonicalTone(tone)} {klass}"
	class:empty-compact={sz === 'compact'}
	class:empty-inline={sz === 'inline'}
	class:empty-loading={spin.visible}
	aria-busy={loading ? 'true' : undefined}
	data-tsu="EmptyState"
	{...rest}
>
	{#if spin.visible}
		<span class="empty-chip">
			<Spinner />
		</span>
	{:else if (icon || iconChildren) && sz !== 'inline'}
		<span class="empty-chip" aria-hidden="true">
			{#if iconChildren}
				<Icon>{@render iconChildren()}</Icon>
			{:else}
				<Icon name={icon} />
			{/if}
		</span>
	{/if}
	{#if title}<p class="empty-title">{title}</p>{/if}
	{#if description}
		<p class="empty-desc">
			{#if typeof description === 'function'}{@render description()}{:else}{description}{/if}
		</p>
	{/if}
	{#if action}
		<div class="empty-action">{@render action()}</div>
	{:else if actionLabel && onAction}
		<div class="empty-action">
			<Button variant="primary" onclick={onAction}>{actionLabel}</Button>
		</div>
	{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: var(--sp-3);
		padding: var(--sp-8) var(--sp-6);
	}
	.empty-compact {
		gap: var(--sp-2);
		padding: var(--sp-4) var(--sp-3);
	}
	/* PageShell owns the page gutter: an empty state inside it adds no inline inset of its own. */
	:global([data-tsu='PageShell']) .empty {
		padding-inline: 0;
	}

	.empty-chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 3rem;
		height: 3rem;
		border-radius: var(--r-lg);
		font-size: var(--fs-xl);
		color: var(--accent-text);
		background: var(--accent-tint);
		border: var(--edge-width) solid var(--accent-line);
	}
	.empty-ok .empty-chip {
		color: var(--ok-text);
		background: var(--ok-tint);
		border-color: var(--ok-line);
	}
	.empty-warn .empty-chip {
		color: var(--warn-text);
		background: var(--warn-tint);
		border-color: var(--warn-line);
	}
	.empty-danger .empty-chip {
		color: var(--danger-text);
		background: var(--danger-tint);
		border-color: var(--danger-line);
	}
	.empty-info .empty-chip {
		color: var(--info-text);
		background: var(--info-tint);
		border-color: var(--info-line);
	}
	.empty-neutral .empty-chip {
		color: var(--text-muted);
		background: var(--surface-fill-2);
		border-color: var(--surface-edge);
	}
	.empty-compact .empty-chip {
		width: 2.25rem;
		height: 2.25rem;
		font-size: var(--fs-lg);
	}
	.empty-inline {
		flex-direction: row;
		justify-content: center;
		gap: var(--sp-2);
		padding: var(--sp-6) var(--sp-4);
	}
	.empty-inline .empty-chip {
		width: auto;
		height: auto;
		font-size: var(--icon-md);
		background: none;
		border: none;
	}
	.empty-inline .empty-title {
		color: var(--text-muted);
		font-weight: var(--fw-normal);
		font-size: var(--fs-sm);
	}
	.empty-inline .empty-desc {
		max-inline-size: none;
	}
	.empty-inline .empty-action {
		margin-top: 0;
	}
	.empty-title {
		margin: 0;
		font-size: var(--fs-base);
		font-weight: var(--fw-semibold);
		color: var(--text);
		line-height: var(--lh-snug);
		text-wrap: balance;
	}
	.empty-desc {
		margin: 0;
		max-inline-size: var(--measure);
		font-size: var(--fs-sm);
		color: var(--text-muted);
		line-height: var(--lh-normal);
		text-wrap: pretty;
	}
	.empty-action {
		margin-top: var(--sp-1);
	}
</style>
