<script module>
	export const meta = {
		title: 'States',
		caption: 'told apart by shape, not by colour; with reduced motion each is one still picture.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, Stack, Text, VoiceBead, type VoiceState } from '@dorsk/tsumikit';

	const states: VoiceState[] = ['listening', 'speaking', 'working', 'waiting', 'needs-you', 'muted', 'idle'];
	const level = () => 0.35 + 0.35 * Math.sin(performance.now() / 300);
</script>

<Cluster gap="var(--sp-6)">
	{#each states as state (state)}
		<Stack gap="var(--sp-2)" align="center">
			<VoiceBead active {state} {level} color="var(--c-violet)" />
			<Text size="xs" tone="muted">{state}</Text>
		</Stack>
	{/each}
</Cluster>
