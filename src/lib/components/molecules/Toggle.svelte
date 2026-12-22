<script lang="ts">
	import type { ControlSize } from '#lib/size.js';
	import { canonicalTone, type Tone } from '#lib/tone.js';
	// Toggle chip — a muted pill/chip that lights up (tinted) when `pressed`.
	// The "on" tint follows `tone` (default accent), so callers recolor it
	// per-use (e.g. warn for behavior, a role tone for message-type filters).
	// Used across the conversation toolbar (filters / formatting / behavior /
	// mobile tabs).
	//
	// A chip shares almost nothing visually with Button, so it owns its own
	// <button> + scoped styles rather than specializing the Button atom.
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { playSound } from '#lib/sound.js';
	import { cutTitle } from './cut-title.js';

	let {
		pressed = false,
		pill = false,
		struck = false,
		tone = 'accent',
		size = 'sm',
		grow = false,
		shrink = true,
		type = 'button',
		disabled = false,
		sound = true,
		onclick,
		class: klass = '',
		children,
		...rest
	}: HTMLButtonAttributes & {
		pressed?: boolean;
		pill?: boolean;
		struck?: boolean;
		/** Colour of the pressed tint. */
		tone?: Tone;
		size?: ControlSize;
		// Share a flex row with siblings (flex: 1 1 0).
		grow?: boolean;
		// `shrink={false}` keeps the chip at its intrinsic width (flex: none).
		shrink?: boolean;
		/** Play UI sounds when enabled globally; false silences this instance. */
		sound?: boolean;
		children?: Snippet;
	} = $props();

	const t = $derived(canonicalTone(tone));

	// CSS cannot see text nodes, so `:last-child` also matches an icon with text after it.
	const markTrailingIcon: Attachment<HTMLElement> = (node) => {
		const sync = () => {
			let last = node.lastChild;
			while (last && (last.nodeType === Node.COMMENT_NODE || !last.textContent?.trim()) && !(last instanceof Element)) {
				last = last.previousSibling;
			}
			node.toggleAttribute('data-icon-last', last instanceof SVGElement);
		};
		sync();
		const observer = new MutationObserver(sync);
		observer.observe(node, { childList: true, characterData: true, subtree: true });
		return () => observer.disconnect();
	};

	function click(e: MouseEvent & { currentTarget: EventTarget & HTMLButtonElement }) {
		const next = !pressed;
		onclick?.(e);
		if (e.defaultPrevented) return;
		playSound(next ? 'toggle-on' : 'toggle-off', sound);
	}
</script>

<!-- tsumikit-lint-ignore no-raw-control -- this component is the toggle chip control -->
<button
	data-tsu="Toggle"
	{...rest}
	{type}
	{disabled}
	onclick={click}
	class="toggle {klass}"
	class:pill
	class:struck
	class:md={size === 'md'}
	class:grow
	class:no-shrink={!shrink}
	class:on={pressed}
	class:tone-neutral={t === 'neutral'}
	class:tone-ok={t === 'ok'}
	class:tone-warn={t === 'warn'}
	class:tone-danger={t === 'danger'}
	class:tone-info={t === 'info'}
	aria-pressed={'aria-pressed' in rest ? rest['aria-pressed'] : pressed}
>
	<span class="label" {@attach cutTitle} {@attach markTrailingIcon}>{@render children?.()}</span>
</button>

<style>
	/* The height is pinned to the control box, never to the line box:
	   an emoji, a 12px Icon and plain text all leave the chip the same height. */
	.toggle {
		display: inline-flex;
		min-width: 0;
		max-width: 100%;
		align-items: center;
		justify-content: center;
		gap: var(--sp-1);
		box-sizing: border-box;
		height: var(--control-sm);
		padding: 0 var(--control-px-sm);
		border-radius: var(--r-sm);
		font-size: var(--control-fs-sm);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-none);
		background: var(--surface-fill-2);
		color: var(--text-muted);
		border: var(--edge-width) solid var(--surface-edge);
		white-space: nowrap;
		user-select: none;
		transition:
			background var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease),
			translate var(--dur-fast) var(--ease),
			scale var(--dur-fast) var(--ease-out);
	}
	.toggle:disabled {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
	.toggle.pill {
		border-radius: var(--r-pill);
	}
	.toggle.md {
		height: var(--control-md);
		padding: 0 var(--control-px-md);
		font-size: var(--control-fs-md);
	}
	.toggle :global(.icon) {
		font-size: var(--control-icon-sm);
	}
	.toggle.md :global(.icon) {
		font-size: var(--control-icon-md);
	}
	/* A label wider than the room ends in an ellipsis; the full text stays
	   in the accessible name and shows as a title while cut. */
	.label {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		line-height: var(--lh-normal);
	}
	.label :global(.icon) {
		margin-inline-end: var(--sp-1);
	}
	.label[data-icon-last] :global(.icon:last-child) {
		margin-inline-end: 0;
	}
	.toggle.grow {
		flex: 1 1 0;
	}
	.toggle.grow .label {
		text-align: center;
	}
	.toggle.no-shrink {
		flex: none;
	}
	@media (hover: hover) and (pointer: fine) {
		.toggle:hover:not(:disabled) {
			border-color: var(--surface-edge-strong);
			translate: 0 calc(-1 * var(--hover-lift));
		}
	}
	.toggle:active:not(:disabled) {
		scale: var(--press-scale);
		transition-duration: var(--dur-press);
	}
	.toggle.on {
		color: var(--accent-text);
		border-color: var(--accent-edge);
		background: var(--accent-tint);
	}
	.toggle.on.tone-neutral {
		color: var(--text);
		border-color: var(--text-muted);
		background: var(--bg-elevated-2);
	}
	.toggle.on.tone-ok {
		color: var(--ok-text);
		border-color: var(--ok-edge);
		background: var(--ok-tint);
	}
	.toggle.on.tone-warn {
		color: var(--warn-text);
		border-color: var(--warn-edge);
		background: var(--warn-tint);
	}
	.toggle.on.tone-danger {
		color: var(--danger-text);
		border-color: var(--danger-edge);
		background: var(--danger-tint);
	}
	.toggle.on.tone-info {
		color: var(--info-text);
		border-color: var(--info-edge);
		background: var(--info-tint);
	}
	.toggle.struck {
		text-decoration: line-through;
	}
	.toggle {
		position: relative;
	}
	.toggle::before {
		content: '';
		position: absolute;
		inset-block: var(--hit-slab-block);
		inset-inline-start: var(--hit-slab-inline);
		inset-inline-end: 0;
	}
	@media (pointer: coarse) {
		.toggle {
			position: relative;
		}
		.toggle::before {
			content: '';
			position: absolute;
			inset-block: var(--touch-slab-block-bordered);
			inset-inline-start: var(--touch-slab-inline);
			inset-inline-end: 0;
		}
	}
</style>
