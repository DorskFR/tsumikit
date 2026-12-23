<script lang="ts">
	import { Button, Disclosure, Input, InputGroup, Select, Textarea } from '../../src/lib/index.js';

	const sizes = ['sm', 'md', 'lg'] as const;
	const segments = (text: string) => [{ text }];
	const variants = [
		{ name: 'plain', props: {} },
		{ name: 'autoresize', props: { autoresize: true } },
		{ name: 'top', props: { autoresize: true, resize: 'top' as const } },
		{ name: 'mirror', props: { autoresize: true, segments } }
	];
</script>

{#each sizes as size (size)}
	{#each variants as v (v.name)}
		<div class="cell"><Textarea id="textarea-{size}-{v.name}" aria-label="t" {size} rows={1} value="H" {...v.props} /></div>
		<div class="cell">
			<InputGroup {size}>
				<Textarea id="textarea-{size}-{v.name}-group" aria-label="t" rows={1} value="H" {...v.props} />
				{#snippet leading()}<Button {size}>H</Button>{/snippet}
				{#snippet trailing()}<Button {size}>H</Button>{/snippet}
			</InputGroup>
		</div>
	{/each}
	<div class="cell"><Input id="input-{size}" aria-label="i" {size} value="H" /></div>
	<div class="cell"><Select id="select-{size}" aria-label="s" {size} options={[{ value: 'h', label: 'H' }]} value="h" /></div>
	<div class="cell"><Button id="button-{size}" {size}>H</Button></div>
{/each}
{#each ['default', 'compact'] as const as size (size)}
	{#each [false, true] as flush (flush)}
		<div class="cell"><Disclosure id="disclosure-{size}{flush ? '-flush' : ''}" {size} {flush}>{#snippet header()}H{/snippet}x</Disclosure></div>
	{/each}
{/each}
<div class="cell"><Textarea id="rows-3" aria-label="t" rows={3} value="H" autoresize /></div>

<style>
	.cell {
		width: 200px;
		height: 64px;
	}
</style>
