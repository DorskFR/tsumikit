<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import Icon from '../../src/lib/components/atoms/Icon.svelte';
	import ButtonGroup from '../../src/lib/components/molecules/ButtonGroup.svelte';

	let {
		size,
		control = false,
		collapseLabels = 'never',
		launchSize,
		launching = false,
		editDisabled = false,
		onlaunch,
		onedit,
		ondiscard,
		rootProps
	}: {
		size?: 'sm' | 'md' | 'lg';
		control?: boolean;
		collapseLabels?: 'never' | 'mobile' | 'container';
		launchSize?: 'sm' | 'md' | 'lg';
		launching?: boolean;
		editDisabled?: boolean;
		onlaunch?: () => void;
		onedit?: () => void;
		ondiscard?: () => void;
		rootProps?: Record<string, unknown>;
	} = $props();
</script>

<button type="button" id="before">before</button>
<ButtonGroup label="Draft actions" {size} {control} {collapseLabels} {...rootProps}>
	<Button variant="primary" size={launchSize} loading={launching} onclick={onlaunch}>
		<Icon name="play" /><span data-label>Launch</span>
	</Button>
	<Button disabled={editDisabled} onclick={onedit}><Icon name="edit" /><span data-label>Edit</span></Button>
	<Button variant="danger" onclick={ondiscard}><Icon name="trash" /><span data-label>Discard</span></Button>
</ButtonGroup>
<Button id="outside">Outside</Button>
