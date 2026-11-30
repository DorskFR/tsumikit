<script lang="ts">
	import RadioGroup, { type RadioOption } from '#lib/components/molecules/RadioGroup.svelte';

	let { variant = 'list' }: { variant?: 'list' | 'rows' } = $props();

	const options: RadioOption[] = [
		{ value: 'fast', label: 'Fast', note: 'Beta', description: 'Uses more memory.', hint: 'About 2x RAM.' },
		{ value: 'lean', label: 'Lean', note: 'New', hint: 'Slower start.' }
	];
	let value = $state('fast');
</script>

<RadioGroup label="Mode" name="mode" {variant} {options} bind:value />
