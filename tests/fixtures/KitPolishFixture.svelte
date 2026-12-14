<script lang="ts">
	import Dot from '../../src/lib/components/atoms/Dot.svelte';
	import TimeDisplay from '../../src/lib/components/atoms/TimeDisplay.svelte';
	import NavBar from '../../src/lib/components/layouts/NavBar.svelte';
	import EmojiPicker from '../../src/lib/components/molecules/EmojiPicker.svelte';
	import IconButton from '../../src/lib/components/molecules/IconButton.svelte';
	import Menu from '../../src/lib/components/molecules/Menu.svelte';
	import Toggle from '../../src/lib/components/molecules/Toggle.svelte';
	import Icon from '../../src/lib/components/atoms/Icon.svelte';

	let { which }: { which: string } = $props();
</script>

{#if which === 'menu'}
	<table id="menu" style="table-layout: fixed; width: 100%; border-collapse: collapse">
		<colgroup><col /><col style="width: 0" /></colgroup>
		<tbody>
			<tr>
				<td style="overflow: hidden; white-space: nowrap">A long setting name that takes the whole row</td>
				<td>
					<Menu label="Row actions" items={[{ label: 'Rename', onselect: () => {} }]}>
						{#snippet trigger()}<Icon name="more" />{/snippet}
					</Menu>
				</td>
			</tr>
		</tbody>
	</table>
{:else if which === 'menu-narrow'}
	<table id="menu" style="table-layout: fixed; width: 320px; border-collapse: collapse">
		<colgroup><col /><col style="width: 12px" /></colgroup>
		<tbody>
			<tr>
				<td style="overflow: hidden; white-space: nowrap; text-overflow: ellipsis">A long setting name that takes the whole row</td>
				<td style="overflow: hidden; padding: 0">
					<Menu label="Row actions" items={[{ label: 'Rename', onselect: () => {} }]}>
						{#snippet trigger()}<Icon name="more" />{/snippet}
					</Menu>
				</td>
			</tr>
		</tbody>
	</table>
	<div id="flex" style="display: flex; width: 200px">
		<span style="flex: 1 0 220px">long label</span>
		<Menu label="Row actions" items={[{ label: 'Rename', onselect: () => {} }]}>
			{#snippet trigger()}<Icon name="more" />{/snippet}
		</Menu>
	</div>
{:else if which === 'navbar'}
	<div id="navbar">
		<NavBar
			label="Project"
			orientation="inline"
			value="deploys"
			items={[
				{ value: 'overview', label: 'Overview', icon: 'home' },
				{ value: 'deploys', label: 'Deploys', icon: 'git-commit', badge: 2 },
				{ value: 'logs', label: 'Logs', icon: 'file-text' },
				{ value: 'settings', label: 'Settings', icon: 'settings' }
			]}
		/>
	</div>
{:else if which === 'reactions'}
	<div id="reactions" style="display: flex; align-items: center; gap: var(--sp-1); padding: var(--sp-6)">
		<Toggle pill pressed>🚀 1</Toggle>
		<EmojiPicker label="Add a reaction" size="sm" onselect={() => {}} />
	</div>
{:else if which === 'transport'}
	<div id="transport" style="display: flex; align-items: center; gap: var(--sp-2); padding: var(--sp-6)">
		<IconButton icon="play" label="Play" box="sm" />
		<TimeDisplay current={96} duration={240} />
	</div>
{:else if which === 'dot'}
	<div id="dot" style="padding: var(--sp-6)"><Dot color="rgb(10, 200, 30)" glow /></div>
{/if}
