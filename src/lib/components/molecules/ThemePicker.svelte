<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// Theme switcher: the trigger shows the active theme's palette swatch and
	// opens a popover grid of swatches, light then dark. Each swatch is scoped
	// with data-theme so its four quadrants resolve that theme's raw palette
	// (--c-bg, --c-surface, --c-text, --c-accent; the derived --bg etc. are
	// resolved once at :root and would not re-scope). The root default theme
	// has no [data-theme] block, so its swatch carries the :root values.
	// Prerendered, the trigger swatch is unscoped: it shows the theme prepainted
	// on <html> until hydration.
	import type { ComponentProps } from 'svelte';
	import type { AnchorAttributes } from '#lib/anchor.js';
	import Popover from '#lib/components/molecules/Popover.svelte';
	import { browser } from '#lib/env.js';
	import { type ThemeDef, theme } from '#lib/stores/theme.svelte.js';
	import { AUTO_THEME } from '#lib/theme-mode.js';

	type TriggerChrome = Pick<
		ComponentProps<typeof Popover>,
		'variant' | 'tone' | 'size' | 'box' | 'pill' | 'control' | 'block' | 'bare' | 'hitArea' | 'placement' | 'disabled'
	>;

	let {
		box = 'md',
		placement = 'bottom-end',
		variant,
		tone,
		size,
		pill,
		control,
		block,
		bare,
		hitArea,
		disabled,
		auto = false,
		autoLabel = kitLabel('auto'),
		autoHelp = kitLabel('followSystem'),
		lightLabel = kitLabel('light'),
		darkLabel = kitLabel('dark'),
		class: klass = '',
		style: styleProp = '',
		...rest
	}: AnchorAttributes & TriggerChrome & Own = $props();

	type Own = {
		/** Offer an "auto" row that follows `prefers-color-scheme`, remembering
		 *  one light and one dark theme. */
		auto?: boolean;
		autoLabel?: string;
		autoHelp?: string;
		lightLabel?: string;
		darkLabel?: string;
		class?: string;
		style?: string;
	};

	let hovered = $state<ThemeDef | null>(null);
	let hoveredAuto = $state(false);
	const isAuto = $derived(auto && theme.mode === AUTO_THEME);
	const shown = $derived(hovered ?? theme.option);
	const groups = $derived(
		(['light', 'dark'] as const).map((mode) => ({
			mode,
			label: mode === 'light' ? lightLabel : darkLabel,
			themes: theme.all.filter((t) => t.mode === mode),
		}))
	);
	const named = (id: string) => theme.all.find((t) => t.id === id)?.label ?? id;
	const autoCaption = $derived(`${autoLabel} · ${named(theme.pref.light)} / ${named(theme.pref.dark)}`);
	const title = $derived(
		!browser ? kitLabel('theme') : isAuto ? `${autoLabel} · ${theme.label}` : kitLabel('themeNamed', theme.label)
	);
	const caption = $derived(
		hoveredAuto || (isAuto && !hovered)
			? autoCaption
			: `${shown.icon ?? theme.fallbackIcon} ${shown.label}`
	);
</script>

{#snippet swatch(id: string | undefined)}
	<span class="swatch" data-theme={id} aria-hidden="true">
		<i class="q bg"></i><i class="q surface"></i><i class="q text"></i><i class="q accent"></i>
	</span>
{/snippet}

<Popover
	{...rest}
	label={title}
	{placement}
	{box}
	{variant}
	{tone}
	{size}
	{pill}
	{control}
	{block}
	{bare}
	{hitArea}
	{disabled}
	triggerClass={klass}
	style={styleProp}
>
	{#snippet trigger()}<span class="trigger" data-tsu="ThemePicker" {title}>{@render swatch(browser ? theme.current : undefined)}{#if isAuto}<span class="auto-dot" aria-hidden="true">◐</span>{/if}</span>{/snippet}
	<div class="panel">
		{#each groups as g (g.mode)}
			<div class="group-label">{g.label}</div>
			<div class="grid" role="group" aria-label="{g.label} themes">
				{#each g.themes as t (t.id)}
					<!-- tsumikit-lint-ignore no-raw-control -- a theme swatch cell of the picker grid -->
					<button
						type="button"
						class="cell"
						class:current={!isAuto && t.id === theme.current}
						class:remembered={isAuto && t.id === theme.pref[g.mode]}
						aria-pressed={!isAuto && t.id === theme.current}
						aria-label={t.label}
						title="{t.icon ?? theme.fallbackIcon} {t.label}"
						onclick={() => theme.set(t.id)}
						onpointerenter={() => (hovered = t)}
						onpointerleave={() => (hovered = null)}
						onfocus={() => (hovered = t)}
						onblur={() => (hovered = null)}
					>
						{@render swatch(t.id)}
					</button>
				{/each}
			</div>
		{/each}
		{#if auto}
			<!-- tsumikit-lint-ignore no-raw-control -- the auto swatch cell of the picker grid -->
			<button
				type="button"
				class="auto"
				class:current={isAuto}
				aria-pressed={isAuto}
				title={autoCaption}
				onclick={() => theme.choose(AUTO_THEME)}
				onpointerenter={() => (hoveredAuto = true)}
				onpointerleave={() => (hoveredAuto = false)}
				onfocus={() => (hoveredAuto = true)}
				onblur={() => (hoveredAuto = false)}
			>
				<span class="auto-glyph" aria-hidden="true">◐</span>
				<span class="auto-text">
					<span class="auto-name">{autoLabel}</span>
					<span class="auto-help">{autoHelp}</span>
				</span>
				<span class="auto-pair" aria-hidden="true">
					{@render swatch(theme.pref.light)}
					<span class="slash">/</span>
					{@render swatch(theme.pref.dark)}
				</span>
			</button>
		{/if}
		<div class="caption" aria-live="polite">{caption}</div>
	</div>
</Popover>

<style>
	.trigger {
		position: relative;
		display: inline-flex;
	}
	.auto-dot {
		position: absolute;
		right: calc(-1 * var(--sp-1-5));
		bottom: calc(-1 * var(--sp-1-5));
		border-radius: var(--r-pill);
		background: var(--bg);
		color: var(--text-muted);
		font-size: var(--fs-xs);
		line-height: var(--lh-none);
	}
	.swatch {
		display: grid;
		grid-template-columns: 1fr 1fr;
		width: 1.25rem;
		height: 1.25rem;
		overflow: hidden;
		border-radius: var(--r-sm);
		box-shadow: var(--ring-inset-edge);
	}
	.q {
		display: block;
	}
	.q.bg {
		background: var(--c-bg);
	}
	.q.surface {
		background: var(--c-surface);
	}
	.q.text {
		background: var(--c-text);
	}
	.q.accent {
		background: var(--c-accent);
	}
	.swatch[data-theme='dark'] .q.bg {
		background: #0f1115;
	}
	.swatch[data-theme='dark'] .q.surface {
		background: #21262f;
	}
	.swatch[data-theme='dark'] .q.text {
		background: #e6e9ef;
	}
	.swatch[data-theme='dark'] .q.accent {
		background: #4cc3f0;
	}
	.panel {
		padding: var(--sp-2);
		width: max-content;
	}
	/* The swatch grid alone sizes the panel; the auto row and caption wrap to it. */
	.auto,
	.caption {
		contain: inline-size;
	}
	.group-label {
		margin: var(--sp-1) var(--sp-1) var(--sp-1);
		font-size: var(--fs-xs);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(6, auto);
		gap: var(--sp-1);
	}
	.cell {
		display: inline-flex;
		padding: var(--sp-0-5);
		border: 2px solid transparent;
		border-radius: var(--r-md);
		background: none;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) ease,
			border-color var(--dur-fast) ease,
			scale var(--dur-fast) var(--ease-out);
	}
	/* Concentric with the cell: outer radius minus border and padding. */
	.cell .swatch {
		width: 1.6rem;
		height: 1.6rem;
		border-radius: calc(var(--r-md) - var(--sp-1));
	}
	.cell:active {
		transition-duration: var(--dur-fast), var(--dur-fast), var(--dur-press);
		scale: var(--press-scale-sm);
	}
	.cell.current {
		border-color: var(--accent);
	}
	.cell.remembered {
		border-color: var(--accent);
		border-style: dashed;
	}
	.cell:focus-visible,
	.auto:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.auto {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		width: 100%;
		margin-top: var(--sp-2);
		padding: var(--sp-1) var(--sp-2);
		border: 2px solid transparent;
		border-top: var(--edge-width) solid var(--surface-edge);
		border-radius: var(--r-md);
		background: none;
		color: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) ease,
			border-color var(--dur-fast) ease;
	}
	@media (hover: hover) and (pointer: fine) {
		.cell:hover,
		.auto:hover {
			background: var(--bg-elevated-2);
			transition-duration: var(--dur-instant);
		}
	}
	.auto.current {
		border-color: var(--accent);
	}
	.auto-glyph {
		font-size: var(--fs-base);
		line-height: var(--lh-none);
	}
	.auto-text {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-width: 0;
	}
	.auto-name {
		font-size: var(--fs-sm);
	}
	.auto-help {
		font-size: var(--fs-xs);
		color: var(--text-muted);
		white-space: normal;
	}
	.auto-pair {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
	}
	.slash {
		color: var(--text-faint);
		font-size: var(--fs-xs);
	}
	.caption {
		margin-top: var(--sp-2);
		text-align: center;
		font-size: var(--fs-sm);
		color: var(--text-muted);
		white-space: normal;
	}
</style>
