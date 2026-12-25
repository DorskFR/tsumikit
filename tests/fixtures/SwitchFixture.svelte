<script lang="ts">
	import Switch from '../../src/lib/components/atoms/Switch.svelte';

	let stored = $state(true);
	let bound = $state(true);
	let refused = $state(true);
	let both = $state(true);
</script>

<Switch label="stored" checked={stored} onclick={() => (stored = !stored)} />
<Switch label="bound" bind:checked={bound} />
<Switch label="refused" checked={refused} onclick={(e) => e.preventDefault()} />
<Switch label="both" bind:checked={both} onclick={() => {}} />
<output>{JSON.stringify({ stored, bound, refused, both })}</output>
