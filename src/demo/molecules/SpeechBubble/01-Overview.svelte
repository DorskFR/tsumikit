<script module>
	export const meta = {
		title: 'Beside its speaker',
		caption: 'from names the side the speaker is on; color tints the name only; actions asks something back.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Avatar, Button, SpeechBubble } from '@dorsk/tsumikit';
</script>

<div class="line">
	<Avatar name="Otto" size="lg" />
	<SpeechBubble name="Otto" color="var(--c-blue)" from="left">Two things are left. The review has one open comment.</SpeechBubble>
</div>
<div class="line end">
	<SpeechBubble name="Super" color="var(--c-amber)" from="right">
		Who is this for?
		{#snippet actions()}
			<Button size="sm" variant="primary">To Super</Button>
			<Button size="sm">To Otto</Button>
		{/snippet}
	</SpeechBubble>
	<Avatar name="Super" size="lg" />
</div>

<style>
	.line {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		width: 100%;
		max-width: 24rem;
	}
	.end {
		justify-content: flex-end;
	}
</style>
