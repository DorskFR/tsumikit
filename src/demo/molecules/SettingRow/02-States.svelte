<script module>
	export const meta = {
		title: 'Long texts',
		caption: 'A long value is cut, a hint goes under the label.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Select, SettingRow, Switch } from '@dorsk/tsumikit';
</script>

<div style="width: 17rem; max-width: 100%">
	<SettingRow label="Voice" value="Default (a voice with quite a long name)">
		<Select variant="ghost" aria-label="Voice"><option>Default</option></Select>
	</SettingRow>
	<SettingRow label="Quiet hours" hint="Nobody speaks up from 22:00 to 7:00"><Switch label="Quiet hours" checked /></SettingRow>
</div>
