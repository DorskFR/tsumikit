<script lang="ts">
	import Slider from '../../src/lib/components/atoms/Slider.svelte';
	import VolumeSlider from '../../src/lib/components/molecules/VolumeSlider.svelte';

	let { which }: { which: string } = $props();
	const marks = [
		{ value: 0, label: 'Start' },
		{ value: 100, label: 'End' }
	];
</script>

<div style="padding: 24px; width: 320px; display: grid; gap: 24px">
	{#if which === 'slider'}
		<div id="ltr"><Slider label="Page" value={25} ticks={[0, 50, 100]} {marks} /></div>
		<div id="rtl" dir="rtl"><Slider label="Page" value={25} ticks={[0, 50, 100]} {marks} /></div>
		<div id="reverse"><Slider label="Page" value={25} ticks={[0, 50, 100]} {marks} reverse /></div>
	{:else}
		<div id="vol-default"><VolumeSlider value={0.5} hideOnTouch={false} /></div>
		<div id="vol-md"><VolumeSlider value={0.5} hideOnTouch={false} muteBox="md" /></div>
		<div id="vol-vertical"><VolumeSlider value={0.5} hideOnTouch={false} orientation="vertical" /></div>
	{/if}
</div>
