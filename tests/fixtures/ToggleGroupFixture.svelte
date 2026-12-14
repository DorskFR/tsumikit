<script lang="ts">
	import ToggleGroup from '../../src/lib/components/molecules/ToggleGroup.svelte';
	import type { ToggleGroupItem } from '../../src/lib/components/molecules/ToggleGroup.svelte';

	let { value = $bindable([]), changes = [] as string[][], disabled = false }: { value?: string[]; changes?: string[][]; disabled?: boolean } = $props();

	const items: ToggleGroupItem[] = [
		{ value: 'merge', label: 'Merge', tone: 'ok' },
		{ value: 'hold', label: 'Hold', tone: 'warn', icon: 'pause' },
		{ value: 'stale', label: 'Stale', disabled: true }
	];
</script>

<ToggleGroup label="Quick actions" {items} bind:value {disabled} class="extra" data-testid="qa" onchange={(v) => changes.push(v)} />
