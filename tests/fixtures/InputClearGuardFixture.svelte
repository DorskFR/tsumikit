<script lang="ts">
	import Input from '../../src/lib/components/atoms/Input.svelte';
	import InputGroup from '../../src/lib/components/molecules/InputGroup.svelte';

	let {
		groupDisabled = false,
		...props
	}: { groupDisabled?: boolean; [key: string]: unknown } = $props();
</script>

{#if groupDisabled}
	<InputGroup disabled>
		<Input aria-label="Probe" clearable {...props} />
	</InputGroup>
{:else}
	<Input aria-label="Probe" clearable {...props} />
{/if}
