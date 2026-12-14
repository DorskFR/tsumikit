<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { avatarHue, avatarInitial } from '#lib/avatar.js';

	type Own = {
		name?: string;
		/** Emoji or character shown instead of the initial. */
		glyph?: string;
		/** Seeds the hashed hue. Defaults to `name`. */
		seed?: string;
		/** Explicit hue (0–359); overrides `seed`. */
		hue?: number;
		/** Fixed palette instead of the hashed hue; `none` drops the fill. */
		tone?: 'accent' | 'neutral' | 'none';
		/** Preset box, or a pixel size. */
		size?: 'xs' | 'sm' | 'md' | 'lg' | number;
		shape?: 'circle' | 'square';
		/** `aria-hidden` when the surrounding element already names the person. */
		decorative?: boolean;
		/** Overlay pinned to the top-right corner (a Dot). */
		status?: Snippet;
		class?: string;
	};
	let {
		name = '',
		glyph,
		seed,
		hue,
		tone,
		size = 'md',
		shape = 'circle',
		decorative = false,
		status,
		class: klass = '',
		style: styleProp,
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, keyof Own> & Own = $props();

	const text = $derived(glyph?.trim() || avatarInitial(name) || '?');
	const hashed = $derived(tone === undefined);
	const hidden = $derived(decorative || !name.trim());
	const resolvedHue = $derived(hashed ? (hue ?? avatarHue(seed ?? name)) : undefined);
	// The fill carries the identity; hues snap to the twelve --id-* theme tokens,
	// which clear 4.5:1 on every bundled theme (tests/avatar-contract.test.js).
	const slot = $derived(resolvedHue === undefined ? undefined : Math.round((((resolvedHue % 360) + 360) % 360) / 30) % 12);
	const hueStyle = $derived(slot === undefined ? '' : `background: var(--id-${slot}-fill); color: var(--id-${slot}-text);`);
	const sizeStyle = $derived.by(() => {
		if (typeof size !== 'number') return '';
		const box = `width: ${size}px; height: ${size}px; font-size: calc(${size}px * ${glyph === undefined ? 0.46 : 0.72});`;
		return shape === 'square' ? `${box} border-radius: calc(${size}px / 4);` : box;
	});
	const inline = $derived(sizeStyle + hueStyle);
</script>

<span
	data-tsu="Avatar"
	class="avatar {klass}"
	class:hued={hashed}
	class:accent={tone === 'accent'}
	class:neutral={tone === 'neutral'}
	class:bare={tone === 'none'}
	class:square={shape === 'square'}
	class:glyph={glyph !== undefined}
	class:size-xs={size === 'xs'}
	class:size-sm={size === 'sm'}
	class:size-lg={size === 'lg'}
	style={inline + (styleProp ?? '') || undefined}
	data-tsu-data={typeof size === 'number' ? 'size' : undefined}
	role={hidden ? undefined : 'img'}
	aria-label={hidden ? undefined : name}
	aria-hidden={hidden ? 'true' : undefined}
	{...rest}
>
	<span class="text" aria-hidden="true">{text}</span>
	{#if status}
		<span class="status">{@render status()}</span>
	{/if}
</span>

<style>
	.avatar {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2rem;
		height: 2rem;
		border-radius: var(--r-pill);
		font-weight: var(--fw-semibold);
		font-size: var(--fs-base);
		line-height: var(--lh-none);
		background: var(--bg-elevated-2);
		color: var(--text-muted);
		user-select: none;
		vertical-align: middle;
	}
	.size-xs {
		width: 1.25rem;
		height: 1.25rem;
		font-size: var(--fs-xs);
	}
	.size-sm {
		width: 1.5rem;
		height: 1.5rem;
		font-size: var(--fs-xs);
	}
	.size-lg {
		width: 2.5rem;
		height: 2.5rem;
		font-size: var(--fs-lg);
	}
	.square {
		border-radius: calc(2rem / 4);
	}
	.square.size-xs {
		border-radius: calc(1.25rem / 4);
	}
	.square.size-sm {
		border-radius: calc(1.5rem / 4);
	}
	.square.size-lg {
		border-radius: calc(2.5rem / 4);
	}
	.accent {
		background: var(--accent-tint);
		color: var(--accent-text);
	}
	.bare {
		background: none;
		color: inherit;
	}
	.glyph {
		font-size: var(--icon-xl);
		font-weight: var(--fw-normal);
	}
	.glyph.size-xs {
		font-size: var(--icon-sm);
	}
	.glyph.size-sm {
		font-size: var(--fs-lg);
	}
	.glyph.size-lg {
		font-size: var(--fs-2xl);
	}
	.text {
		display: block;
		max-width: 100%;
		overflow-x: clip;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.status {
		position: absolute;
		top: 0;
		right: 0;
		display: inline-flex;
		line-height: 0;
		border-radius: var(--r-pill);
		transform: translate(25%, -25%);
		box-shadow: var(--ring-status);
	}
</style>
