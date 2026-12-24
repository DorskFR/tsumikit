<script lang="ts">
	import Button from '#lib/components/atoms/Button.svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import Input from '#lib/components/atoms/Input.svelte';
	import Select from '#lib/components/atoms/Select.svelte';
	import IconButton from '#lib/components/molecules/IconButton.svelte';

	let { loading = false, word = '' }: { loading?: boolean; word?: string } = $props();
	const EN = 'Export every selected conversation to the shared archive folder';
	const JA = '選択したすべての会話を共有アーカイブフォルダーに書き出す';
	const SIZES = ['sm', 'md', 'lg'] as const;
</script>

<div class="col">
	<Button id="en">{EN}</Button>
	<Button id="ja" variant="primary">{JA}</Button>
	<Button id="icon" title="Own title"><Icon name="check" />{EN}</Button>
	<Button id="short">Save</Button>
	<div class="narrow"><Button id="flex">{EN}</Button><Button id="keep" shrink={false}>Keep</Button></div>
	<Button id="lead"><Icon name="check" />Approve</Button>
	<Button id="busy" {loading}>Publish</Button>
	{#each ['ltr', 'rtl'] as const as dir (dir)}
		<div class="lone" {dir}>
			{#each [...SIZES, 'xl'] as const as size (size)}
				{#each ['default', 'primary', 'ghost', 'danger'] as const as variant (variant)}
					<Button {size} {variant} aria-label="Add" data-lone="{dir} {size} {variant}"><Icon name="plus" /></Button>
				{/each}
				<Button {size} data-pair="{dir} {size}"><Icon name="plus" /> Add</Button>
			{/each}
		</div>
	{/each}
	<Button id="grows" aria-label="Add"><Icon name="plus" />{word}</Button>
	{#each SIZES as size (size)}
		<div class="row" data-size={size}>
			<Button {size}>Go</Button>
			<IconButton box={size} label="Add"><Icon name="plus" /></IconButton>
			<Input {size} aria-label="Name" />
			<Select {size} aria-label="Pick" options={[{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }]} />
		</div>
	{/each}
</div>

<style>
	.col {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		width: 320px;
	}
	.lone {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.narrow {
		display: flex;
		gap: 8px;
		width: 200px;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
</style>
