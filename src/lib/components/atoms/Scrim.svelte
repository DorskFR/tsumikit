<script lang="ts" module>
	const open: object[] = [];
</script>

<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import { browser } from '#lib/env.js';

	let {
		onclose,
		hideBelow,
		z = 'var(--z-drawer)',
		label = kitLabel('close'),
		class: klass = '',
		style: styleProp = '',
	}: {
		/** Called on click anywhere on the scrim and on Escape (document-level). */
		onclose?: () => void;
		/** Viewport width (CSS length) under which the scrim is not rendered,
		 *  for overlays that go full-bleed on small screens. */
		hideBelow?: string;
		/** z-index; defaults to the drawer layer. */
		z?: string | number;
		/** Accessible name of the click target. */
		label?: string;
		class?: string;
		style?: string;
	} = $props();

	let hidden = $state(false);

	$effect(() => {
		if (!browser || !hideBelow) {
			hidden = false;
			return;
		}
		const query = matchMedia(`(max-width: ${hideBelow})`);
		const sync = () => {
			hidden = query.matches;
		};
		sync();
		query.addEventListener('change', sync);
		return () => query.removeEventListener('change', sync);
	});

	let el = $state<HTMLButtonElement | null>(null);

	// A click on a menu's button leaves the focus there, so the open layers
	// count, not only where the key was pressed.
	function innerLayerOpen() {
		try {
			const layers = document.querySelectorAll('[popover]:not([popover="manual"]):popover-open, dialog:modal');
			return [...layers].some((layer) => !(el && layer.contains(el)));
		} catch {
			return false;
		}
	}

	// Only the topmost scrim reacts, and never to an Escape aimed at a dialog
	// or popover layered above it.
	$effect(() => {
		if (!browser) return;
		const self = {};
		open.push(self);
		const onKeydown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return;
			if (open.at(-1) !== self || innerLayerOpen()) return;
			const layer = (event.target as Element | null)?.closest?.('dialog[open], [popover]');
			if (layer && !(el && layer.contains(el))) return;
			event.preventDefault();
			onclose?.();
		};
		document.addEventListener('keydown', onKeydown);
		return () => {
			document.removeEventListener('keydown', onKeydown);
			open.splice(open.indexOf(self), 1);
		};
	});
</script>

{#if !hidden}
	<!-- tsumikit-lint-ignore no-raw-control -- the full-bleed dismiss surface behind an overlay, no button chrome -->
	<button
		type="button"
		class="scrim {klass}"
		bind:this={el}
		style={styleProp}
		style:z-index={z}
		aria-label={label}
		tabindex="-1"
		onclick={() => onclose?.()}
		data-tsu="Scrim"
	></button>
{/if}

<style>
	.scrim {
		position: fixed;
		inset: 0;
		padding: 0;
		border: 0;
		background: color-mix(in srgb, var(--bg) 45%, transparent);
		cursor: default;
		transition: opacity var(--dur-base) var(--ease-out);
	}
	@starting-style {
		.scrim {
			opacity: 0;
		}
	}
</style>
