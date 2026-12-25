<script module>
	export const meta = {
		title: 'Three voices, one speaks',
		caption: 'the active one is larger and follows `level`; the button around the bead has the name, the size for a finger and the click.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Button, Cluster, VoiceBead } from '@dorsk/tsumikit';

	const voices = [
		{ name: 'Super', color: 'var(--c-amber)', rest: 'idle' },
		{ name: 'Otto', color: 'var(--c-accent)', rest: 'working' },
		{ name: 'Tax', color: 'var(--c-green)', rest: 'waiting' }
	] as const;
	let active = $state('Super');
	const level = () => {
		const t = performance.now() / 1000;
		return Math.max(0, 0.45 + 0.4 * Math.sin(t * 2.1)) * (0.4 + 0.6 * Math.abs(Math.sin(t * 11.3)));
	};
</script>

<Cluster align="center" gap="var(--sp-2)">
	{#each voices as v (v.name)}
		<Button
			variant="ghost"
			pill
			style="min-height: 72px"
			aria-label="{v.name}, {active === v.name ? 'speaking' : v.rest}"
			aria-pressed={active === v.name}
			onclick={() => (active = v.name)}
		>
			<VoiceBead color={v.color} active={active === v.name} state={active === v.name ? 'speaking' : v.rest} {level} />
		</Button>
	{/each}
</Cluster>
