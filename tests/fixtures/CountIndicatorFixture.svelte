<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import IconButton from '../../src/lib/components/molecules/IconButton.svelte';
	import Popover from '../../src/lib/components/molecules/Popover.svelte';

	let { count, countMax, dot, dotLabel }: { count?: number; countMax?: number; dot?: boolean; dotLabel?: string } = $props();
</script>

<Button id="text" {count} {countMax} {dot} {dotLabel}>Inbox</Button>
<Button id="labelled" aria-label="Inbox" {count} {countMax} {dot} {dotLabel}>I</Button>
<Button id="collapsed" collapseLabel="mobile" {count} {countMax} {dot} {dotLabel}><span data-label>Inbox</span></Button>
<IconButton id="icon" icon="bell" label="Notifications" {count} {countMax} {dot} {dotLabel} />
<Popover id="pop" label="Filters" {count} {countMax} {dot} {dotLabel}>
	{#snippet trigger()}F{/snippet}
	panel
</Popover>
