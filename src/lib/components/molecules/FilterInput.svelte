<script module lang="ts">
	import type { FilterNode, Query } from '#lib/query/ast.js';

	/**
	 * The reactive parse context handed to the `inline`, `display` and `below`
	 * snippets so a host can render arbitrary Svelte nodes (badges, custom
	 * components, chips) inside the bar, over the input or below it — all
	 * derived from the same value.
	 */
	export interface FilterInputContext {
		/** The parsed AST for the current value. */
		ast: Query;
		/** The parsed filter clauses (field/op/value + source span). */
		filters: FilterNode[];
		/** The free-text remainder (non-field terms). */
		text: string;
		/** The raw textual query. */
		value: string;
		/** Splice a clause out by its source span and re-fire onsubmit. */
		remove: (span: [number, number]) => void;
		/** Focus the underlying input. */
		focus: () => void;
	}
</script>

<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import type { ControlSize } from '#lib/size.js';
	// ───────────────────────────────────────────────────────────────────────
	// FilterInput primitive — the headless base of the structured search bar.
	//
	// It owns the input element, parse/suggest, the context-aware suggestion
	// dropdown, keyboard + dropdown navigation and the caret-aware editing
	// helpers (autoQuoteEdit / backspaceEmptyQuotes / closingQuoteExit). It does
	// NOT render below-bar chips — that composition lives in FilterSearchBar. A
	// host can render arbitrary inline nodes via the `inline` snippet (single
	// structured field with badges) and/or below-bar content via `below`.
	//
	// Everything project-specific is INJECTED via `schema` (with per-field async
	// `ValueProvider`s). No `fetch` lives in here; the bar owns the QUERY string.
	// ───────────────────────────────────────────────────────────────────────
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon, { type IconName } from '#lib/components/atoms/Icon.svelte';
	import { filters, freeText } from '#lib/query/ast.js';
	import { autoQuoteEdit, backspaceEmptyQuotes, closingQuoteExit } from '#lib/query/edit.js';
	import { parse } from '#lib/query/parser.js';
	import { type Schema } from '#lib/query/schema.js';
	import { singleQuery, suggestSingle } from '#lib/query/single.js';
	import { suggest, type SuggestState } from '#lib/query/suggest.js';
	import { getFieldContext, warnUnlabelled } from '#lib/field-context.js';
	import { isComposing } from '#lib/ime.js';

	let {
		schema,
		key,
		value = $bindable(''),
		placeholder,
		autoQuote = true,
		showClear = true,
		icon = 'search',
		size = 'md',
		shape = 'square',
		surface = 'base',
		font = 'mono',
		hotkey,
		showHotkey = false,
		grow = false,
		id,
		'aria-describedby': ariaDescribedby,
		'aria-invalid': ariaInvalid,
		onchange,
		onsubmit,
		inline,
		display,
		below,
		class: klass = '',
		style: styleProp = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();

	type Own = {
		schema: Schema;
		/**
		 * Single-key mode: the name (or alias) of the ONE schema field being
		 * edited. `value` then holds the bare value instead of a `key:"value"`
		 * query — no key prefix in the box, the placeholder shows while empty and
		 * completion still runs through that field's provider. The equivalent query
		 * is synthesised for `onchange` and the snippet context.
		 */
		key?: string;
		/** The raw textual query, or the bare value in single-key mode (bindable). */
		value?: string;
		/** Defaults to a sample query, or to nothing in single-key mode. */
		placeholder?: string;
		/**
		 * When a string field's value step opens (`title:`), auto-insert a `""`
		 * pair with the caret inside so multi-word values stay together; Tab exits
		 * the quotes. Set false for bare typing where spaces split the value.
		 * Always off in single-key mode, which quotes nothing.
		 */
		autoQuote?: boolean;
		/** Show the trailing clear (✕) button when the field is non-empty. */
		showClear?: boolean;
		/** Leading icon; pass `null` to hide it. */
		icon?: IconName | null;
		/** `sm` renders a compact-toolbar bar (`--control-height-compact`). */
		size?: ControlSize;
		shape?: 'square' | 'pill';
		/** Theme-aware surface shade of the bar (mirrors Card). */
		surface?: 'base' | 'raised' | 'sunken';
		/** Typeface of the typed text and placeholder; `sans` for plain search boxes. */
		font?: 'mono' | 'sans';
		/** Key (e.g. `'/'`) that focuses the input when pressed outside an editable
		 *  element and without modifiers. */
		hotkey?: string;
		/** Render the hotkey as a `<kbd>` hint, hidden on focus / when non-empty. */
		showHotkey?: boolean;
		/** Fill the available width of a flex/Cluster row (flex: 1). */
		grow?: boolean;
		id?: string;
		'aria-describedby'?: string | null;
		'aria-invalid'?: 'true' | 'false' | boolean | null;
		/** Fires the parsed AST on every change — feed this to your backend. */
		onchange?: (query: Query, raw: string) => void;
		/** Fires on Enter / clear / chip-remove with the raw query string. */
		onsubmit?: (value: string) => void;
		/**
		 * Custom inline content rendered inside the bar, before the input — the
		 * hook for a single structured field that shows badges / custom nodes
		 * inline (no below-bar chips). Receives the reactive parse context.
		 */
		inline?: Snippet<[FilterInputContext]>;
		/**
		 * Rendering of the value shown over the input while the field is blurred
		 * and non-empty — a compact path, a formatted timestamp, a resolved id.
		 * Focusing the input (click, Tab, `hotkey`, `context.focus()`) reveals the
		 * raw text again. It is decoration, never a control: the overlay is
		 * `aria-hidden`, takes no pointer events and adds no tab stop, so the
		 * input stays the single focus target.
		 */
		display?: Snippet<[FilterInputContext]>;
		/**
		 * Content rendered below the bar (e.g. removable chips). FilterSearchBar
		 * passes its chip row here; single-field hosts simply omit it.
		 */
		below?: Snippet<[FilterInputContext]>;
		class?: string;
		style?: string;
	};

	const field = getFieldContext();
	const uid = $props.id();
	const listboxId = `${uid}-lb`;
	let el = $state<HTMLInputElement | null>(null);
	let menuEl = $state<HTMLDivElement | null>(null);
	let menu = $state<SuggestState | null>(null);
	let active = $state(0);
	let open = $state(false);
	let keyboardNavigation = $state(false);
	let focused = $state(false);
	let reqId = 0;

	function isEditable(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		if (target.isContentEditable) return true;
		return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
	}

	$effect(() => {
		if (!hotkey) return;
		const key = hotkey;
		function onHotkey(e: KeyboardEvent) {
			if (e.key !== key || e.defaultPrevented) return;
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (isEditable(e.target)) return;
			e.preventDefault();
			el?.focus();
		}
		document.addEventListener('keydown', onHotkey);
		return () => document.removeEventListener('keydown', onHotkey);
	});

	const single = $derived(!!key);
	const quoting = $derived(autoQuote && !single);
	const hint = $derived(placeholder ?? (single ? '' : 'artist:"Daft Punk" AND year>=2000'));

	// Parsed view (drives the onchange AST + the snippet context).
	const ast = $derived(parse(key ? singleQuery(schema, key, value) : value, schema));
	const chips = $derived(filters(ast));
	const text = $derived(freeText(ast));

	const ctx = $derived<FilterInputContext>({
		ast,
		filters: chips,
		text,
		value,
		remove: removeChip,
		focus: () => el?.focus()
	});

	const showDisplay = $derived(!!display && !focused && !!value);

	// Emit the AST whenever the parse result changes.
	$effect(() => {
		onchange?.(ast, value);
	});

	// Keep keyboard navigation visible without moving the menu under the pointer
	// when the active option changes because of hover.
	$effect(() => {
		active;
		if (!keyboardNavigation || !open || !menuEl) return;
		menuEl.querySelector<HTMLElement>('.fi__opt.is-active')?.scrollIntoView({ block: 'nearest' });
	});

	function setCaret(pos: number) {
		queueMicrotask(() => {
			if (!el) return;
			el.focus();
			el.setSelectionRange(pos, pos);
		});
	}

	function oninput(e: Event) {
		if (quoting && el && (e as InputEvent).inputType?.startsWith('insert')) {
			const pos = el.selectionStart ?? value.length;
			const edit = autoQuoteEdit(schema, value, pos);
			if (edit) {
				value = edit.value;
				setCaret(edit.pos);
				queueMicrotask(refresh);
				return;
			}
		}
		refresh();
	}

	async function refresh() {
		if (!el) return;
		const pos = el.selectionStart ?? value.length;
		const id = ++reqId;
		const next = key ? await suggestSingle(schema, key, value) : await suggest(schema, value, pos);
		if (id !== reqId || document.activeElement !== el) return;
		menu = next;
		active = 0;
		keyboardNavigation = false;
		open = !!next && next.items.length > 0;
	}

	function close() {
		++reqId;
		open = false;
	}

	function accept(i: number) {
		if (!menu || !el) return;
		const s = menu.items[i];
		if (!s) return;
		const [a, b] = menu.span;
		value = value.slice(0, a) + s.insert + value.slice(b);
		let caret = s.caret;
		// A field/operator pick that opens a string field's value step gets the
		// same auto-quotes as manual typing.
		if (quoting && s.advance) {
			const edit = autoQuoteEdit(schema, value, caret);
			if (edit) {
				value = edit.value;
				caret = edit.pos;
			}
		}
		// Restore caret after the inserted text, then re-run suggestions if the
		// step advanced (field → operator → value) so the flow keeps going.
		queueMicrotask(() => {
			if (!el) return;
			el.focus();
			el.setSelectionRange(caret, caret);
			if (s.advance) refresh();
			else close();
		});
	}

	function onkeydown(e: KeyboardEvent) {
		if (isComposing(e)) return;
		if (quoting && el) {
			const pos = el.selectionStart ?? value.length;
			if (e.key === 'Tab') {
				// Inside auto-quotes Tab exits them (takes priority over accepting a
				// dropdown item); elsewhere it falls through to accept.
				const exit = closingQuoteExit(value, pos);
				if (exit !== null) {
					e.preventDefault();
					close();
					setCaret(exit);
					return;
				}
			} else if (e.key === 'Backspace') {
				const edit = backspaceEmptyQuotes(value, pos);
				if (edit) {
					e.preventDefault();
					value = edit.value;
					setCaret(edit.pos);
					queueMicrotask(refresh);
					return;
				}
			}
		}
		if (!open || !menu) {
			if (e.key === 'Enter') submit();
			else if (e.key === 'Escape') close();
			return;
		}
		switch (e.key) {
			case 'ArrowDown':
				e.preventDefault();
				keyboardNavigation = true;
				active = (active + 1) % menu.items.length;
				break;
			case 'ArrowUp':
				e.preventDefault();
				keyboardNavigation = true;
				active = (active - 1 + menu.items.length) % menu.items.length;
				break;
			case 'Enter':
			case 'Tab':
				e.preventDefault();
				accept(active);
				break;
			case 'Escape':
				e.preventDefault();
				close();
				break;
		}
	}

	function submit() {
		close();
		onsubmit?.(value);
	}

	function removeChip(span: [number, number]) {
		// Single-key spans index the synthesised query, not the box: the only
		// clause there is the value itself, so removing it empties the field.
		if (single) {
			value = '';
			onsubmit?.('');
			queueMicrotask(() => el?.focus());
			return;
		}
		// Splice the clause out, plus trailing spaces to avoid doubles.
		const [a, b] = span;
		let end = b;
		while (value[end] === ' ') end++;
		value = (value.slice(0, a) + value.slice(end)).replace(/\s{2,}/g, ' ').trim();
		onsubmit?.(value);
		queueMicrotask(() => el?.focus());
	}

	$effect(() => warnUnlabelled(el, 'FilterInput'));

	const kindLabel: Record<string, string> = $derived({
		field: kitLabel('fields'),
		operator: kitLabel('operators'),
		value: kitLabel('values')
	});
</script>

<div
	{...rest}
	class="fi {klass}"
	style={styleProp}
	class:fi--sm={size === 'sm'}
	class:fi--pill={shape === 'pill'}
	class:surface-raised={surface === 'raised'}
	class:surface-sunken={surface === 'sunken'}
	class:fi--grow={grow}
	class:fi--sans={font === 'sans'}
	data-tsu="FilterInput"
>
	<div class="fi__bar">
		{#if icon}<span class="fi__icon"><Icon name={icon} label={kitLabel('search')} /></span>{/if}
		{#if inline}{@render inline(ctx)}{/if}
		<span class="fi__field">
			<!-- tsumikit-lint-ignore no-raw-control -- the query field with its own inline token styling -->
			<input
				bind:this={el}
				bind:value
				class="fi__input"
				class:fi__input--masked={showDisplay}
				id={id ?? field?.id}
				aria-describedby={ariaDescribedby ?? field?.describedBy}
				aria-invalid={ariaInvalid ?? (field?.invalid ? 'true' : undefined)}
				role="combobox"
				aria-autocomplete="list"
				aria-expanded={open && !!menu}
				aria-controls={open && menu ? listboxId : undefined}
				aria-activedescendant={open && menu ? `${uid}-opt-${active}` : undefined}
				spellcheck="false"
				autocomplete="off"
				placeholder={hint}
				{oninput}
				onclick={refresh}
				onkeyup={(e) => {
					if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') refresh();
				}}
				onfocus={() => {
					focused = true;
					refresh();
				}}
				onblur={() => {
					focused = false;
					setTimeout(() => {
						if (document.activeElement !== el) close();
					}, 120);
				}}
				{onkeydown}
			/>
			{#if display && showDisplay}
				<span class="fi__display" aria-hidden="true">{@render display(ctx)}</span>
			{/if}
		</span>
		{#if showHotkey && hotkey && !focused && !value}
			<kbd class="fi__kbd" aria-hidden="true">{hotkey}</kbd>
		{/if}
		{#if showClear && value}
			<!-- tsumikit-lint-ignore no-raw-control -- the clear glyph sits inside the field box -->
			<button
				type="button"
				class="fi__clear"
				title={kitLabel('clear')}
				onclick={() => {
					value = '';
					onsubmit?.('');
					el?.focus();
				}}
			>
				<Icon name="x" label={kitLabel('clear')} />
			</button>
		{/if}
	</div>

	{#if open && menu}
		<div bind:this={menuEl} id={listboxId} class="fi__menu" role="listbox" aria-label={kindLabel[menu.kind]}>
			<div class="fi__menu-head">{kindLabel[menu.kind]}</div>
			{#each menu.items as item, i (`${i}:${item.insert}`)}
				<!-- tsumikit-lint-ignore no-raw-control -- a listbox suggestion row -->
				<button
					type="button"
					id="{uid}-opt-{i}"
					class="fi__opt"
					class:is-active={i === active}
					role="option"
					tabindex="-1"
					aria-selected={i === active}
					onmousedown={(e) => e.preventDefault()}
					onmouseenter={() => {
						keyboardNavigation = false;
						active = i;
					}}
					onclick={() => accept(i)}
				>
					<span class="fi__opt-label">{item.label}</span>
					{#if item.hint}<span class="fi__opt-hint">{item.hint}</span>{/if}
					{#if item.code}<span class="fi__opt-code">{item.code}</span>{/if}
				</button>
			{/each}
		</div>
	{/if}
</div>

{#if below}{@render below(ctx)}{/if}

<style>
	.fi {
		position: relative;
	}
	.fi--grow {
		flex: 1 1 0;
		min-width: 0;
	}
	.fi__bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		padding: 0 var(--control-px-md);
		min-height: var(--control-height-default);
		background: var(--bg-elevated);
		border: var(--edge-width) solid var(--control-edge);
		border-radius: var(--r-md);
		transition:
			border-color var(--dur-fast) ease,
			box-shadow var(--dur-fast) ease;
	}
	.fi--sm .fi__bar {
		min-height: var(--control-height-compact);
		padding: 0 var(--control-px-sm);
	}
	.fi--sm :is(.fi__icon, .fi__clear) {
		font-size: var(--control-icon-sm);
	}
	.fi--sm .fi__input {
		font-size: var(--control-fs-sm);
	}
	.fi--pill .fi__bar {
		border-radius: var(--r-control);
		padding-inline: var(--sp-4);
	}
	.surface-raised .fi__bar {
		background: var(--surface);
	}
	.surface-sunken .fi__bar {
		background: var(--bg-elevated-2);
	}
	.fi__kbd {
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		line-height: var(--lh-none);
		color: var(--text-faint);
		border: var(--edge-width) solid var(--border);
		border-radius: var(--r-sm);
		padding: var(--sp-0-5) var(--sp-1);
	}
	.fi__bar:focus-within {
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-dim);
	}
	.fi__bar:has(:focus-visible) {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	.fi__icon {
		display: flex;
		font-size: var(--control-icon-md);
		color: var(--text-faint);
	}
	.fi__field {
		position: relative;
		display: flex;
		flex: 1;
		align-self: stretch;
		margin-block: calc(-1 * var(--edge-width));
		min-width: min(100%, 6rem);
	}
	.fi__display {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		overflow: hidden;
		pointer-events: none;
	}
	.fi__input {
		flex: 1;
		border: 0;
		background: transparent;
		color: var(--text);
		font-family: var(--font-numeric);
		font-variant-numeric: tabular-nums;
		font-size: var(--control-fs-md);
		outline: none;
		min-width: 0;
	}
	@media (pointer: coarse) {
		.fi__input {
			font-size: max(16px, var(--control-fs-md));
		}
		.fi--sm .fi__input {
			font-size: max(16px, var(--control-fs-sm));
		}
	}
	.fi--sans .fi__input {
		font-family: var(--font-sans);
	}
	.fi__input::placeholder {
		color: var(--text-faint);
	}
	.fi__input--masked {
		color: transparent;
	}
	.fi__clear {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		align-self: stretch;
		margin-block: calc(-1 * var(--edge-width));
		min-width: var(--box-xs);
		border: 0;
		background: transparent;
		font-size: var(--control-icon-md);
		color: var(--text-muted);
		cursor: pointer;
		padding: var(--sp-1);
		border-radius: var(--r-sm);
		transition:
			color var(--dur-fast) ease,
			background-color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			scale var(--dur-fast) var(--ease-out);
	}
	@starting-style {
		.fi__clear {
			opacity: 0;
		}
	}
	@media (pointer: coarse) {
		.fi__clear::before {
			content: '';
			position: absolute;
			inset-block: var(--hit-slab-block);
			inset-inline-start: var(--touch-slab-inline);
			inset-inline-end: calc(-1 * var(--control-px-sm));
		}
	}
	.fi__clear:active {
		transition:
			color var(--dur-fast) ease,
			background-color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			scale var(--dur-press) var(--ease-out);
		scale: var(--press-scale-sm);
	}
	@media (hover: hover) and (pointer: fine) {
		.fi__clear:hover {
			color: var(--text);
			background: var(--bg-elevated-2);
		}
	}

	.fi__menu {
		position: absolute;
		top: calc(100% + var(--sp-1));
		left: 0;
		right: 0;
		z-index: var(--z-drawer);
		background: var(--raised-fill);
		border: var(--edge-width) solid var(--raised-edge);
		border-radius: var(--r-md);
		box-shadow: var(--shadow-lg);
		padding: var(--sp-1);
		max-height: 320px;
		overflow-y: auto;
		transform-origin: top left;
		transition:
			opacity var(--dur-fast) var(--ease-out),
			scale var(--dur-fast) var(--ease-out),
			translate var(--dur-fast) var(--ease-out);
	}
	@starting-style {
		.fi__menu {
			opacity: 0;
			scale: var(--enter-scale);
			translate: 0 calc(-1 * var(--shift-sm));
		}
	}
	.fi__menu-head {
		font-size: var(--fs-xs);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
		padding: var(--sp-2) var(--sp-2) var(--sp-1);
	}
	.fi__opt {
		display: flex;
		align-items: baseline;
		gap: var(--sp-2);
		width: 100%;
		text-align: left;
		border: 0;
		background: transparent;
		color: var(--text);
		padding: var(--sp-2);
		border-radius: var(--r-sm);
		cursor: pointer;
		font-size: var(--fs-sm);
		transition: background-color var(--dur-fast) ease;
	}
	/* Highlight lands instantly and fades out: list navigation is high frequency. */
	.fi__opt.is-active {
		background: var(--accent-dim);
		transition-duration: var(--dur-instant);
	}
	.fi__opt-label {
		font-weight: var(--fw-semibold);
	}
	.fi__opt-hint {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	.fi__opt-code {
		margin-left: auto;
		font-family: var(--font-numeric);
		font-variant-numeric: tabular-nums;
		font-size: var(--fs-xs);
		color: var(--text-muted);
		background: var(--bg-elevated-2);
		padding: 0 var(--sp-1);
		border-radius: var(--r-sm);
	}
</style>
