<script module>
	export const meta = {
		title: 'A small panel',
		caption: 'Rows with a value are covered by a ghost Select, so the whole row opens it; a Switch sits at the end of its row; stacked Buttons close the panel.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Button, Card, Select, SettingRow, Switch } from '@dorsk/tsumikit';

	const TILE = 'background: var(--bg-elevated-2); border-color: transparent';
	let voice = $state('juniper');
	let speed = $state('1');
	let others = $state(true);
</script>

<Card padding="sm" style="width: 17rem; max-width: 100%">
	<SettingRow label="Voice" value={voice}>
		<Select variant="ghost" bind:value={voice} aria-label="Voice">
			<option>juniper</option>
			<option>heart</option>
			<option>onyx</option>
		</Select>
	</SettingRow>
	<SettingRow label="Speed" value="{speed}×">
		<Select variant="ghost" bind:value={speed} aria-label="Speed">
			<option value="1">1×</option>
			<option value="1.25">1.25×</option>
			<option value="1.5">1.5×</option>
		</Select>
	</SettingRow>
	<SettingRow label="Others may speak up"><Switch label="Others may speak up" bind:checked={others} /></SettingRow>
	<div class="tiles">
		<Button variant="ghost" layout="stacked" glyph="mic-off" style={TILE}>Mute</Button>
		<Button variant="ghost" layout="stacked" glyph="arrow-right" style={TILE}>Open</Button>
		<Button variant="ghost" layout="stacked" glyph="x" tone="danger" style={TILE}>End</Button>
	</div>
</Card>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--sp-2);
		padding: var(--sp-2) var(--sp-1) var(--sp-1);
	}
</style>
