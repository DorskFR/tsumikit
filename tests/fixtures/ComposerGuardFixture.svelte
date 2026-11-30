<script lang="ts">
	import Composer from '$lib/components/molecules/Composer.svelte';

	let {
		busy = false,
		disabled = false,
		accept,
		attach = true,
		value = $bindable(''),
		attachments = $bindable([]),
		onfiles = () => {},
		onsubmit = () => {}
	}: {
		busy?: boolean;
		disabled?: boolean;
		accept?: string;
		attach?: boolean;
		value?: string;
		attachments?: File[];
		onfiles?: (files: File[]) => void;
		onsubmit?: (value: string, files: File[]) => void;
	} = $props();
</script>

<Composer bind:value bind:attachments {busy} {disabled} {accept} onfiles={attach ? onfiles : undefined} {onsubmit} submitOn="enter" />
