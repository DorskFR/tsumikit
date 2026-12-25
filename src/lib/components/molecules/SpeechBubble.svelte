<script lang="ts">
	// Words that belong to something at the edge of the page: an avatar, a floating
	// voice, a character. A quiet card with a tail towards whoever speaks. The caller
	// places it; `--speech-tail` moves the tail along the side (50% by default).
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Own = {
		/** Who says it, first line. */
		name?: string;
		/** Colour of the name, a token such as `var(--c-violet)`. */
		color?: string;
		/** The side the speaker is on. */
		from?: 'left' | 'right';
		/** What to answer: a row under the words. */
		actions?: Snippet;
		class?: string;
		style?: string;
		children?: Snippet;
	};

	let {
		name,
		color,
		from = 'left',
		actions,
		class: klass = '',
		style: styleProp = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, keyof Own> & Own = $props();
</script>

<div
	{...rest}
	data-tsu="SpeechBubble"
	class="speech from-{from} {klass}"
	style="{color ? `--speech-color:${color};` : ''}{styleProp}"
>
	{#if name}<span class="speech-name">{name}</span>{/if}
	{#if children}<div class="speech-body">{@render children()}</div>{/if}
	{#if actions}<div class="speech-actions">{@render actions()}</div>{/if}
</div>

<style>
	.speech {
		--tail: calc(var(--sp-2) + var(--sp-0-5));
		position: relative;
		display: flex;
		flex-direction: column;
		width: fit-content;
		max-width: 100%;
		padding: var(--sp-2) var(--sp-3) var(--sp-3);
		border: var(--edge-width) solid var(--overlay-edge);
		border-radius: var(--r-lg);
		background: var(--overlay-fill);
		box-shadow: var(--overlay-shadow);
		color: var(--text);
		font-size: var(--fs-sm);
		overflow-wrap: anywhere;
	}
	/* A turned square whose two outer edges continue the border. */
	.speech::after {
		content: '';
		position: absolute;
		top: clamp(var(--r-lg), var(--speech-tail, 50%), calc(100% - var(--r-lg)));
		width: var(--tail);
		height: var(--tail);
		border: inherit;
		border-inline-start-color: transparent;
		border-block-end-color: transparent;
		border-start-end-radius: calc(var(--r-sm) / 2);
		background: linear-gradient(to top right, transparent 50%, var(--overlay-fill) 50%);
		transform: translateY(-50%) rotate(45deg);
	}
	.from-right::after {
		right: calc(var(--tail) / -2);
	}
	.from-left::after {
		left: calc(var(--tail) / -2);
		transform: translateY(-50%) rotate(-135deg);
	}
	.speech-name {
		color: var(--speech-color, var(--text-muted));
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
	}
	.speech-body {
		min-height: 0;
	}
	.speech-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		margin-top: var(--sp-2);
	}
</style>
