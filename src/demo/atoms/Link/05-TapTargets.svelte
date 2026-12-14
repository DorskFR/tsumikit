<script module>
	export const meta = {
		title: 'Tap-sized and wrapping links',
		caption: 'The sweep line and the highlight follow the text, line by line; a standalone `block` link is its own line box and a full 44px target on touch, while a link inside prose stays inline.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Link, Text } from '@dorsk/tsumikit';

	const variants = ['sweep', 'highlight'] as const;
</script>

{#each variants as v (v)}
	<div class="taps" data-fx-link={v}>
		<Text size="sm" tone="muted" mono>data-fx-link="{v}"</Text>
		<Link block href="#link">Exam tasks</Link>
		<Link block href="#link" underline="always">https://example.org/sources/a-long-reference-url-that-wraps</Link>
		<Text>
			A link inside prose <Link href="#link" underline="always">wraps across lines and keeps its line under every one of them</Link> as the sentence continues.
		</Text>
	</div>
{/each}

<style>
	.taps {
		display: grid;
		gap: var(--sp-3);
		max-width: 16rem;
		overflow-wrap: anywhere;
	}
</style>
