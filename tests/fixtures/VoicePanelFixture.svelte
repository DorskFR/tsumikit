<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import Select from '../../src/lib/components/atoms/Select.svelte';
	import Switch from '../../src/lib/components/atoms/Switch.svelte';
	import SettingRow from '../../src/lib/components/molecules/SettingRow.svelte';
	import SpeechBubble from '../../src/lib/components/molecules/SpeechBubble.svelte';

	let voice = $state('juniper');
</script>

<div id="rows" style="width: 17rem">
	<SettingRow label="Voice" value="{voice}, which has quite a long name for this row">
		<Select variant="ghost" bind:value={voice} aria-label="Voice"><option>juniper</option><option>onyx</option></Select>
	</SettingRow>
	<SettingRow label="Others may speak up"><Switch label="Others may speak up" /></SettingRow>
	<SettingRow label="Quiet hours" hint="From 22:00 to 7:00"><Button size="sm">Change</Button></SettingRow>
</div>
<div style="padding: 2rem; width: 20rem">
	<SpeechBubble id="left" name="Otto" from="left">Two things are left.</SpeechBubble>
	<SpeechBubble id="right" name="Super" from="right" style="--speech-tail: 1000px">Averyveryverylongwordthatdoesnotfitintothebubbleatallandhastobreaksomewhere</SpeechBubble>
</div>
