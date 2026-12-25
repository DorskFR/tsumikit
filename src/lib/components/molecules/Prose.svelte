<script lang="ts">
	// Markdown style contract: headings, paragraphs, inline/block code, tables,
	// quotes, lists and images, driven by the --md-* tokens. Feed it rendered
	// `html` or children markup.
	import type { Snippet } from 'svelte';
	import { kitLabel } from '#lib/labels.svelte.js';
	import { scrollFocusWithin } from '#lib/scroll-focus.js';
	import { type HTMLValue, type SanitizeOptions, sanitizedHTML } from '#lib/trusted-html.js';

	let {
		html,
		sanitize,
		children,
		compact = false,
		wrap = false,
		class: klass = '',
		style: styleProp = ''
	}: {
		/** Rendered as-is: it MUST be trusted or sanitized, tsumikit does not sanitize
		 *  it unless `sanitize` is set. Pass `TrustedHTML` under Trusted Types. */
		html?: HTMLValue;
		/** Sanitize `html` client-side: `setHTML` where supported, else `fallback`. */
		sanitize?: boolean | SanitizeOptions;
		children?: Snippet;
		/** Tighter vertical rhythm for chat bubbles. */
		compact?: boolean;
		/** Code blocks wrap long lines instead of scrolling sideways. */
		wrap?: boolean;
		class?: string;
		style?: string;
	} = $props();

	const focusScrollers = scrollFocusWithin('pre, table', (node) => kitLabel(node.tagName === 'TABLE' ? 'table' : 'code'));
</script>

{#if sanitize && html !== undefined}
	<div data-tsu="Prose" class="prose {klass}" class:compact class:wrap style={styleProp} {@attach sanitizedHTML(html, sanitize === true ? {} : sanitize)} {@attach focusScrollers}></div>
{:else}
	<div data-tsu="Prose" class="prose {klass}" class:compact class:wrap style={styleProp} {@attach focusScrollers}>
		{#if html !== undefined}{@html html}{:else}{@render children?.()}{/if}
	</div>
{/if}

<style>
	.prose {
		color: var(--md-text);
		font-size: var(--fs-sm);
		line-height: var(--lh-normal);
		max-inline-size: var(--measure);
		overflow-wrap: anywhere;
	}
	/* No more specific than the gaps below, which therefore win. */
	.prose :global(:where(p, pre, blockquote, ul, ol)) {
		margin: 0;
	}
	.prose :global(> * + *) {
		margin-top: var(--sp-3);
	}
	.compact :global(> * + *) {
		margin-top: var(--sp-2);
	}
	.prose :global(:is(p, li, blockquote)) {
		text-wrap: pretty;
	}
	.prose :global(h1),
	.prose :global(h2),
	.prose :global(h3),
	.prose :global(h4) {
		margin-bottom: 0;
		color: var(--md-heading);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-tight);
	}
	.prose :global(> :is(h1, h2, h3, h4):not(:first-child)) {
		margin-top: var(--sp-6);
	}
	.compact :global(> :is(h1, h2, h3, h4):not(:first-child)) {
		margin-top: var(--sp-4);
	}
	.prose :global(> :is(h1, h2, h3, h4) + *) {
		margin-top: var(--sp-2);
	}
	.prose :global(h1) {
		font-size: var(--fs-xl);
	}
	.prose :global(h2) {
		font-size: var(--fs-lg);
	}
	.prose :global(h3) {
		font-size: var(--fs-base);
	}
	.prose :global(h4) {
		font-size: var(--fs-base);
	}
	.prose :global(strong) {
		color: var(--md-strong);
		font-weight: var(--fw-semibold);
	}
	.prose :global(a) {
		color: var(--accent);
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.prose :global(code) {
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		color: var(--md-code);
		background: var(--md-code-bg);
		padding: 0 var(--sp-1);
		border-radius: var(--r-sm);
		word-break: break-all;
	}
	.prose :global(pre) {
		padding: var(--sp-3);
		background: var(--surface-fill);
		border: var(--edge-width) solid var(--surface-edge);
		border-radius: var(--r-md);
		overflow-x: auto;
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		line-height: var(--lh-normal);
	}
	.wrap :global(pre) {
		overflow-x: visible;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.prose :global(pre code) {
		display: block;
		width: max-content;
		padding: 0;
		background: none;
		color: inherit;
		font-size: inherit;
	}
	.wrap :global(pre code) {
		width: auto;
	}
	.prose :global(:is(pre, table):focus-visible) {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.prose :global(blockquote) {
		padding-inline-start: var(--sp-3);
		border-inline-start: 3px solid var(--border-strong);
		color: var(--text-muted);
	}
	.prose :global(ul),
	.prose :global(ol) {
		padding-inline-start: var(--sp-6);
	}
	.prose :global(li + li) {
		margin-top: var(--sp-1);
	}
	.prose :global(table) {
		display: block;
		width: max-content;
		max-width: 100%;
		overflow-x: auto;
		border-collapse: collapse;
		font-size: var(--fs-xs);
	}
	.prose :global(th),
	.prose :global(td) {
		padding: var(--sp-1) var(--sp-2);
		border: var(--edge-width) solid var(--surface-edge);
		text-align: left;
		vertical-align: top;
		overflow-wrap: normal;
		text-wrap: pretty;
	}
	.prose :global(th) {
		background: var(--surface-fill-2);
		color: var(--text-muted);
		font-weight: var(--fw-semibold);
	}
	.prose :global(img) {
		max-width: 100%;
		height: auto;
		border-radius: var(--r-md);
	}
	.prose :global(hr) {
		border: 0;
		border-top: var(--edge-width) solid var(--surface-edge);
	}
</style>
