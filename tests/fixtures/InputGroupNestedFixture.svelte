<script lang="ts">
	import Icon from '../../src/lib/components/atoms/Icon.svelte';
	import Textarea from '../../src/lib/components/atoms/Textarea.svelte';
	import FileButton from '../../src/lib/components/molecules/FileButton.svelte';
	import IconButton from '../../src/lib/components/molecules/IconButton.svelte';
	import InputGroup from '../../src/lib/components/molecules/InputGroup.svelte';
	import Popover from '../../src/lib/components/molecules/Popover.svelte';
	import type { ControlSize } from '../../src/lib/size';

	let { size, value }: { size: ControlSize; value: string } = $props();
</script>

<InputGroup {size}>
	{#snippet leading()}
		<span class="tools">
			<FileButton iconOnly icon="upload" label="Attach" variant="ghost" box={size} onfiles={() => {}} />
			<span class="tools">
				<IconButton label="Dictate" box={size}><Icon name="audio-lines" /></IconButton>
			</span>
			<Popover label="Options" variant="ghost" box={size}>
				{#snippet trigger()}<Icon name="chevron-down" />{/snippet}
				Options
			</Popover>
		</span>
	{/snippet}
	<Textarea aria-label="Message" autoresize rows={1} {value} />
	{#snippet trailing()}
		<span class="tools">
			<IconButton label="Mute" box={size}><Icon name="volume" /></IconButton>
			<IconButton label="Send" box={size}><Icon name="send" /></IconButton>
		</span>
	{/snippet}
</InputGroup>

<style>
	.tools {
		display: inline-flex;
		align-items: center;
	}
</style>
