<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { IconName } from '#lib/components/atoms/Icon.svelte';
	import type { Tone } from '#lib/tone.js';

	/** The shared Tone; `warning` is an alias of `warn`. */
	export type NotificationTone = Tone | 'warning';

	export interface NotificationAction {
		id: string;
		label: string;
		variant?: 'default' | 'primary' | 'ghost' | 'danger';
		/** Ask inline ("Reject?" Confirm / Cancel) before firing. */
		requiresConfirm?: boolean;
		/** Label of the confirming button; defaults to `label`. */
		confirmLabel?: string;
	}

	export interface NotificationData {
		id: string;
		title: string;
		text?: string;
		/** Date, epoch ms or ISO string. */
		time: Date | number | string;
		icon?: IconName;
		tone?: Tone | 'warning';
		unread?: boolean;
		/** Resolved label ("Approved on phone"): the item turns muted and drops its actions. */
		state?: string;
		actions?: NotificationAction[];
		href?: string;
		/** Heading to list it under instead of its day; items of a group stand together. */
		group?: string;
		/** No dismiss button, also where the list has them: it goes once it is settled. */
		fixed?: boolean;
	}

	export type NotificationIcon = IconName | Snippet;
</script>

<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import { tick } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Badge from '#lib/components/atoms/Badge.svelte';
	import Button from '#lib/components/atoms/Button.svelte';
	import Dot from '#lib/components/atoms/Dot.svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import IconButton from './IconButton.svelte';
	import Menu, { type MenuItem } from './Menu.svelte';
	import Timestamp from './Timestamp.svelte';
	import { canonicalTone } from '#lib/tone.js';

	type Hue = Exclude<Tone, 'success'>;
	const TONE_ICON: Record<Hue, IconName> = {
		neutral: 'bell',
		accent: 'bell',
		info: 'info',
		ok: 'check',
		warn: 'warning',
		danger: 'warning',
	};
	const VISIBLE_ACTIONS = 2;

	type Own = {
		title: string;
		text?: string;
		time: Date | number | string;
		/** Kit icon name or a snippet; defaults to a glyph matching `tone`. */
		icon?: NotificationIcon;
		tone?: Tone | 'warning';
		unread?: boolean;
		state?: string;
		actions?: NotificationAction[];
		href?: string;
		/** `onaction` may return a promise; the action stays pending until it settles,
		 *  or until `state` / `actions` change. */
		onaction?: (id: string) => unknown;
		onopen?: () => void;
		/** Shows a dismiss button when set. */
		ondismiss?: () => void;
		dismissLabel?: string;
		moreLabel?: string;
		cancelLabel?: string;
		unreadLabel?: string;
		/** Two lines at most: the title with the time, the text with its actions as text links.
		 *  Text that does not fit is cut, so leave actions out where it must be read first. */
		compact?: boolean;
		/** Mount the item as an `li` inside a list. */
		as?: 'div' | 'li';
		class?: string;
	};

	let {
		title,
		text,
		time,
		icon,
		tone = 'neutral',
		unread = false,
		state: stateLabel,
		actions = [],
		href,
		onaction,
		onopen,
		ondismiss,
		dismissLabel = kitLabel('dismiss'),
		moreLabel = kitLabel('moreActions'),
		cancelLabel = kitLabel('cancel'),
		unreadLabel = kitLabel('unread'),
		compact = false,
		as = 'div',
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, keyof Own> & Own = $props();

	const hue = $derived<Hue>(tone === 'warning' ? 'warn' : canonicalTone(tone));
	const resolved = $derived(Boolean(stateLabel));
	const glyph = $derived(typeof icon === 'function' ? null : (icon ?? TONE_ICON[hue]));
	const iconSnippet = $derived(typeof icon === 'function' ? icon : null);
	const visible = $derived(resolved ? [] : actions.slice(0, VISIBLE_ACTIONS));
	const overflow = $derived(resolved ? [] : actions.slice(VISIBLE_ACTIONS));

	let pendingId = $state<string | null>(null);
	let confirming = $state<NotificationAction | null>(null);
	let expanded = $state(false);
	let clamped = $state(false);
	let textEl = $state<HTMLElement | null>(null);
	let linkEl = $state<HTMLAnchorElement | null>(null);
	let rootEl = $state<HTMLElement | null>(null);

	async function focusIn(selector: string, fallback?: string) {
		await tick();
		const el =
			rootEl?.querySelector<HTMLElement>(selector) ??
			(fallback ? rootEl?.querySelector<HTMLElement>(fallback) : null);
		el?.focus();
	}

	function returnFocus(id: string) {
		const key = id.replace(/["\\]/g, '\\$&');
		void focusIn(
			`.notif-actions [data-action="${key}"]:not([data-confirm])`,
			'.notif-actions [aria-haspopup]',
		);
	}

	function cancelConfirm() {
		const id = confirming?.id;
		confirming = null;
		if (id !== undefined) returnFocus(id);
	}

	$effect(() => {
		void stateLabel;
		void actions;
		pendingId = null;
		confirming = null;
	});

	$effect(() => {
		void text;
		const el = textEl;
		if (!el || expanded) return;
		const measure = () => {
			clamped = el.scrollHeight > el.clientHeight + 1;
		};
		measure();
		if (typeof ResizeObserver === 'undefined') return;
		// A closed Drawer lays nothing out: the text gets its size when the panel opens.
		const resize = new ResizeObserver(measure);
		resize.observe(el);
		return () => resize.disconnect();
	});

	function request(action: NotificationAction) {
		if (pendingId !== null || resolved) return;
		if (action.requiresConfirm && confirming?.id !== action.id) {
			confirming = action;
			void focusIn('.notif-actions [data-confirm]');
			return;
		}
		const wasConfirming = confirming !== null;
		confirming = null;
		if (wasConfirming) returnFocus(action.id);
		pendingId = action.id;
		const result = onaction?.(action.id) as PromiseLike<unknown> | undefined;
		if (typeof result?.then === 'function') {
			const settle = () => {
				if (pendingId === action.id) pendingId = null;
			};
			result.then(settle, settle);
		}
	}

	const menuItems = $derived<MenuItem[]>(
		overflow.map((a) => ({
			id: a.id,
			label: a.label,
			danger: a.variant === 'danger',
			disabled: pendingId !== null,
			onselect: () => request(a),
		})),
	);

	function open() {
		if (href && linkEl) linkEl.click();
		else onopen?.();
	}

	function onRootClick(e: MouseEvent) {
		const target = e.target as Element;
		// The panel around the list is a popover too: only a control inside the item keeps the click.
		const control = target.closest('button, a, input, [role="menu"], [popover]');
		if (control && rootEl?.contains(control)) return;
		open();
	}

	function onRootKeydown(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.target !== e.currentTarget) return;
		e.preventDefault();
		open();
	}
</script>

{#snippet line()}
	{#if text || resolved || visible.length}
		<div class="notif-line">
			{#if text}<p bind:this={textEl} class="notif-text">{text}</p>{/if}
			{#if resolved}
				<span class="notif-done">{stateLabel}</span>
			{:else if confirming}
				<span class="notif-links" role="group" aria-label={confirming.label}>
					<Button
						variant="link"
						size="sm"
						tone={confirming.variant === 'danger' ? 'danger' : undefined}
						data-action={confirming.id}
						data-confirm
						onclick={() => confirming && request(confirming)}>{confirming.confirmLabel ?? confirming.label}?</Button
					>
					<Button variant="link" size="sm" onclick={cancelConfirm}>{cancelLabel}</Button>
				</span>
			{:else if visible.length}
				<span class="notif-links">
					{#each visible as action (action.id)}
						<Button
							variant="link"
							size="sm"
							tone={action.variant === 'danger' ? 'danger' : undefined}
							data-action={action.id}
							disabled={pendingId !== null}
							onclick={() => request(action)}>{action.label}</Button
						>
					{/each}
					{#if overflow.length}
						<Menu label={moreLabel} items={menuItems} size="sm" variant="ghost" placement="bottom-end">
							{#snippet trigger()}<Icon name="more" />{/snippet}
						</Menu>
					{/if}
				</span>
			{/if}
		</div>
	{/if}
{/snippet}

<svelte:element
	this={as}
	bind:this={rootEl}
	{...rest}
	data-tsu="NotificationItem"
	data-tone={hue}
	data-unread={unread || undefined}
	data-resolved={resolved || undefined}
	class="notif {klass}"
	class:linked={Boolean(href)}
	class:compact
	onclick={onRootClick}
	onkeydown={onRootKeydown}
>
	<span class="notif-icon" aria-hidden="true">
		{#if iconSnippet}{@render iconSnippet()}{:else if glyph}<Icon name={glyph} />{/if}
	</span>
	<div class="notif-main">
		<div class="notif-head">
			{#if href}
				<a bind:this={linkEl} class="notif-title" {href} onclick={() => onopen?.()}>{title}</a>
			{:else}
				<span class="notif-title">{title}</span>
			{/if}
			<span class="notif-time"><Timestamp value={time} mode="relative" details={false} size="xs" /></span>
			{#if unread}
				<span class="notif-dot"><Dot color="var(--accent)" /><span class="sr-only">{unreadLabel}</span></span>
			{/if}
		</div>
		{#if compact}{@render line()}{/if}
		{#if text && !compact}
			<p bind:this={textEl} class="notif-text" class:expanded>{text}</p>
			{#if clamped || expanded}
				<!-- tsumikit-lint-ignore no-raw-control -- an inline show-more text toggle under the body -->
				<button type="button" class="notif-more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
					{expanded ? kitLabel('showLess') : kitLabel('showMore')}
				</button>
			{/if}
		{/if}
		{#if compact}
			<!-- Its state and actions stand beside the text. -->
		{:else if resolved}
			<span class="notif-state"><Badge tone="muted" size="sm" border={false}>{stateLabel}</Badge></span>
		{:else if confirming}
			<div class="notif-actions" role="group" aria-label={confirming.label}>
				<span class="notif-ask">{confirming.label}?</span>
				<Button
					size="sm"
					variant={confirming.variant === 'danger' ? 'danger' : 'primary'}
					data-action={confirming.id}
					data-confirm
					onclick={() => confirming && request(confirming)}
				>
					{confirming.confirmLabel ?? confirming.label}
				</Button>
				<Button size="sm" variant="ghost" onclick={cancelConfirm}>{cancelLabel}</Button>
			</div>
		{:else if visible.length}
			<div class="notif-actions">
				{#each visible as action (action.id)}
					<Button
						size="sm"
						variant={action.variant ?? 'default'}
						data-action={action.id}
						loading={pendingId === action.id}
						disabled={pendingId !== null && pendingId !== action.id}
						onclick={() => request(action)}
					>
						{action.label}
					</Button>
				{/each}
				{#if overflow.length}
					<Menu label={moreLabel} items={menuItems} size="sm" variant="ghost" placement="bottom-end">
						{#snippet trigger()}<Icon name="more" />{/snippet}
					</Menu>
				{/if}
			</div>
		{/if}
	</div>
	{#if ondismiss || (href && !compact)}
		<span class="notif-trail">
			{#if ondismiss}
				<span class="notif-dismiss">
					<IconButton icon="x" label={dismissLabel} inline onclick={() => ondismiss?.()} />
				</span>
			{/if}
			{#if href && !compact}<span class="notif-chevron" aria-hidden="true"><Icon name="chevron-right" /></span>{/if}
		</span>
	{/if}
</svelte:element>

<style>
	.notif {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--sp-3);
		padding: var(--sp-3);
		border-radius: var(--r-md);
		list-style: none;
		color: var(--text);
		cursor: default;
	}
	.notif:focus-visible {
		outline-offset: var(--focus-ring-offset-inset);
		border-radius: var(--r-md);
	}
	@media (hover: hover) and (pointer: fine) {
		.notif:hover {
			background: var(--bg-elevated-2);
		}
	}
	.notif.linked {
		cursor: pointer;
	}
	.notif.linked:active:not(:has(button:active)) {
		background: var(--bg-elevated-2);
	}
	.notif-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--box-md);
		height: var(--box-md);
		border-radius: var(--r-md);
		background: var(--surface-fill-2);
		color: var(--text-muted);
	}
	.notif-icon :global(.icon) {
		font-size: var(--icon-md);
	}
	.notif[data-tone='info'] .notif-icon {
		background: var(--info-tint);
		color: var(--info-text);
	}
	.notif[data-tone='accent'] .notif-icon {
		background: var(--accent-tint);
		color: var(--accent-text);
	}
	.notif[data-tone='ok'] .notif-icon {
		background: var(--ok-tint);
		color: var(--ok-text);
	}
	.notif[data-tone='warn'] .notif-icon {
		background: var(--warn-tint);
		color: var(--warn-text);
	}
	.notif[data-tone='danger'] .notif-icon {
		background: var(--danger-tint);
		color: var(--danger-text);
	}
	.notif-main {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		min-width: 0;
	}
	.notif-head {
		display: flex;
		align-items: baseline;
		gap: var(--sp-2);
		min-width: 0;
	}
	.notif-title {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--fw-semibold);
		font-size: var(--fs-sm);
		color: inherit;
		text-decoration: none;
	}
	a.notif-title:hover {
		text-decoration: underline;
	}
	@media (pointer: coarse) {
		a.notif-title {
			line-height: var(--touch-target);
		}
	}
	.notif-time {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.notif-dot {
		flex: none;
		display: inline-flex;
		align-self: center;
	}
	.notif-text {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-muted);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.notif-text.expanded {
		display: block;
		overflow: visible;
	}
	.notif-more {
		align-self: flex-start;
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
	}
	.notif-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		margin-top: var(--sp-1);
	}
	@media (pointer: coarse) {
		.notif-actions {
			gap: var(--sp-3);
		}
		.notif-actions > :global(button:is(.btn, .pop-trigger)) {
			min-width: var(--touch-target);
			min-height: var(--touch-target);
		}
		/* The box is the whole target, so the kit's hit slab would only reach into the gap. */
		.notif-actions > :global(button:is(.btn, .pop-trigger))::before,
		.notif-actions > :global(button:is(.btn, .pop-trigger))::after {
			content: none;
		}
		.notif-more {
			min-width: var(--touch-target);
			min-height: var(--touch-target);
			margin-top: calc(-1 * var(--sp-3));
			text-align: start;
		}
	}
	.notif-ask {
		font-size: var(--fs-sm);
		font-weight: var(--fw-semibold);
	}
	.notif-state {
		display: flex;
		margin-top: var(--sp-1);
	}
	.notif[data-resolved] .notif-head {
		color: var(--text-muted);
	}
	.notif[data-resolved] .notif-icon {
		background: var(--surface-fill-2);
		color: var(--text-muted);
	}
	.notif-trail {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--sp-2);
	}
	.linked .notif-trail {
		align-self: stretch;
	}
	.notif-dismiss {
		display: inline-flex;
	}
	.notif-chevron {
		display: inline-flex;
		margin-block: auto;
		color: var(--text-muted);
		font-size: var(--icon-md);
	}
	.compact {
		gap: var(--sp-2);
		padding: var(--sp-2) var(--sp-3);
	}
	.compact .notif-icon {
		width: var(--box-sm);
		height: var(--box-sm);
		border-radius: var(--r-sm);
	}
	.compact .notif-icon :global(.icon) {
		font-size: var(--icon-sm);
	}
	.compact .notif-main {
		gap: 0;
	}
	.compact .notif-time {
		flex: none;
		overflow: visible;
	}
	.notif-line {
		display: flex;
		align-items: baseline;
		gap: var(--sp-3);
		min-width: 0;
	}
	.notif-line .notif-text {
		flex: 1 1 auto;
		min-width: 0;
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.notif-links {
		flex: none;
		display: inline-flex;
		align-items: baseline;
		gap: var(--sp-3);
	}
	.notif-links > :global(.btn) {
		font-size: var(--fs-xs);
		font-weight: var(--fw-normal);
	}
	.notif-done {
		flex: none;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	@media (pointer: coarse) {
		.compact a.notif-title {
			line-height: inherit;
		}
		.notif-links {
			gap: var(--sp-6);
		}
		/* The row is the target; its two lines together reach the touch size. */
		.compact {
			min-height: var(--touch-target);
		}
	}
</style>
