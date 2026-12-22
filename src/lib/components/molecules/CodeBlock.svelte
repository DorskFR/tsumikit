<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// Code block — dependency-free chrome around your code. It does NOT bundle a
	// highlighter (that would break the zero-dep promise and bloat the bundle).
	// Three ways to feed it, cheapest first:
	//   • plain `code` (no highlighting, fully escaped);
	//   • a `highlight` callback (code, lang) => HTML you provide;
	//   • pre-rendered `html` (e.g. from a server/build step).
	// HTML from either is rendered as-is unless `sanitize` is set.
	// Class-based highlighters (highlight.js, Prism) are auto-themed: their token
	// classes are mapped to the --syn-* theme tokens globally (see app.css), so
	// the colors track every theme. Provides a language label, copy button,
	// optional line numbers and soft-wrap toggle.
	import { scrollFocus } from '#lib/scroll-focus.js';
	import CopyButton from '#lib/components/molecules/CopyButton.svelte';
	import { type HTMLValue, type SanitizeOptions, sanitizedHTML } from '#lib/trusted-html.js';

	let {
		code,
		lang,
		html,
		highlight,
		sanitize,
		filename,
		showLineNumbers = false,
		wrap = false,
		copy = true,
		maxHeight,
		collapsible = false,
		expandLabel = kitLabel('showMore'),
		collapseLabel = kitLabel('showLess'),
		breakAll = false,
		class: klass = ''
	}: {
		code: string;
		/** Language label (and hint passed to `highlight`). */
		lang?: string;
		/** Pre-highlighted HTML (overrides `highlight`). MUST be trusted or sanitized:
		 *  tsumikit does not sanitize it unless `sanitize` is set. */
		html?: HTMLValue;
		/** Highlighter callback returning HTML for `code`; same trust rule as `html`. */
		highlight?: (code: string, lang?: string) => HTMLValue;
		/** Sanitize `html` / `highlight` output client-side: `setHTML` where supported, else `fallback`. */
		sanitize?: boolean | SanitizeOptions;
		filename?: string;
		showLineNumbers?: boolean;
		wrap?: boolean;
		copy?: boolean;
		/** Cap the body height; scrolls past it (or expands when `collapsible`). */
		maxHeight?: string;
		/** With `maxHeight`, a toggle in the header expands the body instead of scrolling. */
		collapsible?: boolean;
		expandLabel?: string;
		collapseLabel?: string;
		/** Break long unbroken strings (secrets, hashes) anywhere. */
		breakAll?: boolean;
		class?: string;
	} = $props();

	let expanded = $state(false);

	const rendered = $derived(html ?? (highlight ? highlight(code, lang) : null));
	const lines = $derived(showLineNumbers ? code.replace(/\n$/, '').split('\n').length : 0);
	const hasHeader = $derived(!!(filename || lang || copy || (collapsible && maxHeight)));
	const capped = $derived(!!maxHeight && !(collapsible && expanded));
</script>

<figure class="codeblock {klass}" data-tsu="CodeBlock">
	{#if hasHeader}
		<figcaption class="cb-head">
			<span class="cb-name">{filename ?? lang ?? ''}</span>
			<div class="spacer"></div>
			{#if collapsible && maxHeight}
				<!-- tsumikit-lint-ignore no-raw-control -- a header text toggle sized to the caption line -->
				<button type="button" class="cb-toggle" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
					{expanded ? collapseLabel : expandLabel}
				</button>
			{/if}
			{#if copy}<CopyButton text={code} showLabel={false} />{/if}
		</figcaption>
	{/if}
	<div {@attach scrollFocus(() => filename ?? lang ?? kitLabel('code'))} class="cb-body" class:wrap class:numbered={showLineNumbers} class:break-all={breakAll} style:max-height={capped ? maxHeight : undefined}>
		{#if showLineNumbers}
			<span class="cb-gutter" aria-hidden="true">
				{#each { length: lines } as _, i (i)}<span>{i + 1}</span>{/each}
			</span>
		{/if}
		<pre class="cb-pre">{#if sanitize && rendered}<code
					class="cb-code hljs"
					{@attach sanitizedHTML(rendered, sanitize === true ? {} : sanitize)}
				></code>{:else}<code class="cb-code" class:hljs={!!rendered}
					>{#if rendered}{@html rendered}{:else}{code}{/if}</code
				>{/if}</pre>
	</div>
</figure>

<style>
	.codeblock {
		margin: 0;
		border: var(--edge-width) solid var(--surface-edge);
		border-radius: var(--r-lg);
		background: var(--bg);
	}
	.cb-head {
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-1) var(--sp-1) var(--sp-1) var(--sp-3);
		background: var(--surface-fill-2);
		border-bottom: var(--edge-width) solid var(--surface-edge);
		font-size: var(--fs-xs);
		/* tsumikit-lint-ignore no-raw-font -- the header names a file or language, a code identifier */
		font-family: var(--font-mono);
		color: var(--text-muted);
	}
	.cb-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.cb-body:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.cb-body {
		display: flex;
		align-items: flex-start;
		border-radius: var(--r-lg);
		overflow: auto;
		-webkit-overflow-scrolling: touch;
	}
	.cb-head + .cb-body {
		border-start-start-radius: 0;
		border-start-end-radius: 0;
	}
	.cb-gutter {
		flex: none;
		display: flex;
		flex-direction: column;
		padding: var(--sp-3) var(--sp-2);
		text-align: right;
		color: var(--text-faint);
		background: var(--surface-fill);
		border-right: var(--edge-width) solid var(--surface-edge);
		user-select: none;
		/* tsumikit-lint-ignore no-raw-font -- line numbers share the code's metrics so each sits on its line */
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		line-height: var(--lh-normal);
	}
	.cb-pre {
		margin: 0;
		padding: var(--sp-3);
		flex: 1;
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		line-height: var(--lh-normal);
		color: var(--md-text, var(--text));
		tab-size: 2;
	}
	.cb-body.wrap .cb-pre {
		white-space: pre-wrap;
		word-break: break-word;
	}
	.cb-body.break-all .cb-pre {
		white-space: pre-wrap;
		word-break: break-all;
	}
	.cb-toggle {
		align-self: stretch;
		border: 0;
		background: none;
		padding: 0 var(--sp-1);
		font: inherit;
		color: var(--accent);
		cursor: pointer;
	}
	.cb-body.numbered .cb-pre {
		white-space: pre; /* keep lines aligned with the gutter */
	}
</style>
