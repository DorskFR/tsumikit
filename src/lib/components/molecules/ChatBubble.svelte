<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// One conversation line: role-tinted bubble with a meta row, optional
	// actions, delivery state, clamp-and-expand body and a copy affordance.
	import type { Snippet } from 'svelte';
	import Badge from '#lib/components/atoms/Badge.svelte';
	import Button from '#lib/components/atoms/Button.svelte';
	import CopyButton from '#lib/components/molecules/CopyButton.svelte';
	import Prose from '#lib/components/molecules/Prose.svelte';
	import Timestamp from '#lib/components/molecules/Timestamp.svelte';
	import { renderTrustedMarkdown } from '#lib/markdown.js';
	import type { TimeInput } from '#lib/timestamp.js';

	let {
		role = 'assistant',
		roleLabel,
		align,
		timestamp,
		meta,
		footer,
		markdown,
		actions,
		state: delivery,
		onretry,
		retryLabel = kitLabel('retry'),
		clamp,
		expandLabel = kitLabel('showMore'),
		collapseLabel = kitLabel('showLess'),
		selected = false,
		copyText,
		children,
		class: klass = '',
		style: styleProp = ''
	}: {
		role?: 'user' | 'assistant' | 'system' | 'tool' | 'mcp';
		/** Text of the role pill; defaults to the role name. */
		roleLabel?: string;
		/** Defaults to `end` for the user, `start` otherwise. */
		align?: 'start' | 'end';
		/** Rendered as a `Timestamp` after the role pill. */
		timestamp?: TimeInput;
		meta?: Snippet;
		/** Muted row under the body: durations, token usage, file info. */
		footer?: Snippet;
		/** Rendered through `renderTrustedMarkdown` into `Prose` when `children` is absent. */
		markdown?: string;
		actions?: Snippet;
		state?: 'sending' | 'failed';
		onretry?: () => void;
		retryLabel?: string;
		/** Max visible lines before an expand toggle appears. */
		clamp?: number;
		expandLabel?: string;
		collapseLabel?: string;
		selected?: boolean;
		/** Renders a CopyButton in the actions row. */
		copyText?: string;
		children?: Snippet;
		class?: string;
		style?: string;
	} = $props();

	const side = $derived(align ?? (role === 'user' ? 'end' : 'start'));
	let expanded = $state(false);
	const html = $derived(children || markdown === undefined ? undefined : renderTrustedMarkdown(markdown));
</script>

<article
	data-tsu="ChatBubble"
	data-role={role}
	data-state={delivery}
	data-selected={selected || undefined}
	class="bubble role-{role} align-{side} {klass}"
	class:selected
	class:clamped={!!clamp && !expanded}
	style={styleProp}
>
	<header class="meta">
		<Badge size="xs" class="role-pill">{roleLabel ?? role}</Badge>
		{#if timestamp !== undefined}<Timestamp value={timestamp} mode="time" size="xs" />{/if}
		{#if meta}{@render meta()}{/if}
		{#if delivery === 'sending'}<span class="state">sending…</span>{/if}
		{#if delivery === 'failed'}
			<span class="state failed">not delivered</span>
			{#if onretry}<Button size="sm" variant="link" onclick={onretry}>{retryLabel}</Button>{/if}
		{/if}
		{#if actions || copyText}
			<span class="actions">
				{#if actions}{@render actions()}{/if}
				{#if copyText}<CopyButton text={copyText} showLabel={false} box={actions ? 'sm' : 'xs'} />{/if}
			</span>
		{/if}
	</header>
	<div
		class="body"
		style:-webkit-line-clamp={clamp && !expanded ? clamp : undefined}
		style:line-clamp={clamp && !expanded ? clamp : undefined}
	>
		{#if children}{@render children()}{:else if html !== undefined}<Prose compact {html} />{/if}
	</div>
	{#if clamp}
		<Button size="sm" variant="link" onclick={() => (expanded = !expanded)}>
			{expanded ? collapseLabel : expandLabel}
		</Button>
	{/if}
	{#if footer}<footer class="footer">{@render footer()}</footer>{/if}
</article>

<style>
	.bubble {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		max-width: min(100%, 72ch);
		padding: var(--sp-2) var(--sp-3);
		border: var(--edge-width) solid var(--role-assistant-edge);
		border-inline-start: 3px solid var(--role-assistant);
		border-radius: var(--r-lg);
		background: var(--role-assistant-wash);
		font-size: var(--fs-sm);
	}
	.role-user {
		border-color: var(--role-user-edge);
		border-inline-start-color: var(--role-user);
		background: var(--role-user-wash);
	}
	.role-system {
		border-color: var(--role-system-edge);
		border-inline-start-color: var(--role-system);
		background: var(--role-system-wash);
	}
	.role-tool {
		border-color: var(--role-tool-edge);
		border-inline-start-color: var(--role-tool);
		background: var(--role-tool-wash);
	}
	.role-mcp {
		border-color: var(--role-mcp-edge);
		border-inline-start-color: var(--role-mcp);
		background: var(--role-mcp-wash);
	}
	.align-end {
		align-self: flex-end;
	}
	.align-start {
		align-self: flex-start;
	}
	.selected {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	.bubble[data-state='sending'] {
		border-style: dashed;
	}
	.meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--sp-2);
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	@media (pointer: coarse) {
		.meta {
			row-gap: var(--sp-6);
		}
	}
	.meta :global(.role-pill) {
		color: var(--text);
		border-color: var(--role-assistant-line);
		text-transform: capitalize;
	}
	.role-user .meta :global(.role-pill) {
		border-color: var(--role-user-line);
	}
	.role-system .meta :global(.role-pill) {
		border-color: var(--role-system-line);
	}
	.role-tool .meta :global(.role-pill) {
		border-color: var(--role-tool-line);
	}
	.role-mcp .meta :global(.role-pill) {
		border-color: var(--role-mcp-line);
	}
	.state.failed {
		color: var(--danger-text);
	}
	.actions {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		margin-inline-start: auto;
	}
	.body {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.clamped .body {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
		padding: calc(var(--focus-ring-width) + var(--focus-ring-offset));
		padding-block-end: 0;
		margin: calc(-1 * (var(--focus-ring-width) + var(--focus-ring-offset)));
		margin-block-end: 0;
	}
</style>
