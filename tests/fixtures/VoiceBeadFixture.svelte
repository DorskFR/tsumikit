<script lang="ts">
	import VoiceBead from '../../src/lib/components/atoms/VoiceBead.svelte';
	import type { VoiceState } from '../../src/lib/voice-bead.js';

	const all: VoiceState[] = ['listening', 'speaking', 'working', 'waiting', 'needs-you', 'muted', 'idle'];
	let first = $state<VoiceState>('idle');
	let second = $state<VoiceState>('idle');
	let label = $state<string>();
	let color = $state('var(--c-amber)');
	export const set = (to: { first?: VoiceState; second?: VoiceState; label?: string; color?: string }) => {
		first = to.first ?? first;
		second = to.second ?? second;
		label = to.label;
		color = to.color ?? color;
	};
	const level = () => (globalThis as { loud?: number }).loud ?? 0;
</script>

<div id="all">
	{#each all as state (state)}<VoiceBead id={state} {state} size={56} color="#ffc24b" />{/each}
</div>
<button id="tap" type="button" style="margin: 0 0 0 200px"><VoiceBead id="first" active state={first} {level} {color} {label} /></button>
<VoiceBead id="second" state={second} color="var(--c-green)" />
