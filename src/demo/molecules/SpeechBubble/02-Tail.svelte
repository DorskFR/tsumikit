<script module>
	export const meta = {
		title: 'Where the tail sits',
		caption: 'tail moves it down the side, in px, and never onto a rounded corner; long words break.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { SpeechBubble } from '@dorsk/tsumikit';
</script>

<div style="width: 17rem; max-width: 100%">
	<SpeechBubble name="Otto" from="left" tail={20}>The tail is near the top, because the speaker sits beside the first line and the words go on below it.</SpeechBubble>
</div>
<div style="width: 17rem; max-width: 100%">
	<SpeechBubble from="right" tail={1000}>Without a name, the tail at the very end: src/lib/components/molecules/SpeechBubble.svelte</SpeechBubble>
</div>
