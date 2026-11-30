<script lang="ts">
	import Button from '#lib/components/atoms/Button.svelte';
	import IconButton from '#lib/components/molecules/IconButton.svelte';

	let {
		loading = false,
		disabled = false,
		onclick = () => {}
	}: { loading?: boolean; disabled?: boolean; onclick?: (id: string) => void } = $props();
</script>

<form id="form" onsubmit={(e) => (e.preventDefault(), onclick('submit'))}>
	<Button id="save" type="submit" {loading} {disabled} onclick={() => onclick('save')}>Save</Button>
	<IconButton id="icon" icon="x" label="Close" {loading} {disabled} onclick={() => onclick('icon')} />
</form>
<Button id="pay" href="#paid" {loading} {disabled} onclick={() => onclick('pay')}>Pay</Button>
<Button id="lk-on" variant="link">On</Button>
<Button id="lk-off" variant="link" aria-disabled="true" onclick={() => onclick('lk-off')}>Off</Button>
