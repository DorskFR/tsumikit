<script lang="ts">
	// A voice as light in a bead of smoked glass: a hollow of water while it hears the
	// user, a crest while it speaks, a swirl while it works. It only draws and takes no
	// clicks: put it into the button that belongs to it, whose name says the state.
	import { untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Bead, colorOf, type VoiceState } from '#lib/voice-bead.js';

	type Own = {
		state?: VoiceState;
		/** Any CSS colour, a token such as `var(--c-violet)`. */
		color?: string;
		/** How loud it is now, 0 to 1; asked about 24 times a second while it hears or speaks. */
		level?: () => number;
		/** The one the user talks with: larger, and its swirl never rests. */
		active?: boolean;
		/** Diameter in px; 56 for the active one, else 34. */
		size?: number;
		/** Words beside it, shown while they are set. */
		label?: string;
		/** The side of the bead the words are on. */
		labelSide?: 'left' | 'right';
		class?: string;
		style?: string;
	};

	let {
		state: voice = 'idle',
		color = 'var(--accent)',
		level = () => 0,
		active = false,
		size,
		label,
		labelSide = 'left',
		class: klass = '',
		style: styleProp = '',
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, keyof Own> & Own = $props();

	const px = $derived(size ?? (active ? 56 : 34));
	let canvas: HTMLCanvasElement;
	let bead = $state.raw<Bead>();
	let reduced = $state(false);
	let theme = $state(0);
	/** Stays while the words fade out. */
	let words = $state('');
	$effect.pre(() => {
		if (label) words = label;
	});

	$effect(() => {
		const made = new Bead(canvas, () => level());
		bead = made;
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		const follow = () => (reduced = motion.matches);
		follow();
		motion.addEventListener('change', follow);
		const themes = new MutationObserver(() => theme++);
		themes.observe(document.documentElement, { attributes: true });
		return () => {
			made.destroy();
			themes.disconnect();
			motion.removeEventListener('change', follow);
		};
	});
	let was = 0;
	$effect(() => {
		if (was && was !== px && !untrack(() => reduced))
			canvas.animate([{ transform: `scale(${was / px})` }, { transform: 'none' }], { duration: 240, easing: 'ease' });
		was = px;
	});
	$effect(() => {
		void theme;
		void color;
		bead?.set({ state: voice, color: colorOf(canvas), size: px, active, reduced });
	});
</script>

<span
	{...rest}
	data-tsu="VoiceBead"
	data-state={voice}
	class="bead {klass}"
	style={styleProp}
	style:width="{px}px"
	style:height="{px}px"
	aria-hidden="true"
>
	<canvas bind:this={canvas} style:caret-color={color}></canvas>
	<span class="words on-{labelSide}" class:shown={!!label}>{words}</span>
</span>

<style>
	.bead {
		position: relative;
		display: inline-block;
		flex: none;
		pointer-events: none;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		box-shadow:
			0 2px 6px color-mix(in srgb, black 73%, transparent),
			0 0 0 1px color-mix(in srgb, black 60%, transparent);
	}
	.words {
		position: absolute;
		top: 50%;
		padding: var(--sp-2) var(--sp-4);
		background: radial-gradient(ellipse closest-side, color-mix(in srgb, var(--bg) 93%, transparent) 42%, transparent);
		color: var(--text);
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		white-space: nowrap;
		opacity: 0;
		transform: translateY(-50%);
		transition: opacity 0.18s;
	}
	.on-left {
		right: calc(100% - var(--sp-2));
	}
	.on-right {
		left: calc(100% - var(--sp-2));
	}
	.shown {
		opacity: 1;
	}
	@media (prefers-reduced-motion: reduce) {
		.words {
			transition: none;
		}
	}
</style>
