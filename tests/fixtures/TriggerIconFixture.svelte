<script lang="ts">
	import { Button, Icon, Menu, Popover, Toggle } from '../../src/lib/index.js';

	const sizes = ['sm', 'md', 'lg'] as const;
	const items = [{ label: 'Sign out', onselect: () => {} }];
	const long = 'someone.with.a.very.long.address@example.com';
</script>

{#snippet wrapped()}<span style="display: inline-flex"><Icon name="user" /></span>{/snippet}
{#snippet bare()}<Icon name="user" />{/snippet}
{#snippet withText()}<span style="display: inline-flex; align-items: center; gap: 4px"><Icon name="user" />Account</span>{/snippet}
{#snippet cut()}{long}{/snippet}

{#each sizes as size (size)}
	<div class="row" style="display: flex; gap: 8px; padding: 8px">
		{#each [['wrapped', wrapped], ['bare', bare], ['text', withText]] as const as [kind, trigger] (kind)}
			<span data-case="Menu {size} {kind}"><Menu {items} {size} variant="ghost" label="Account" {trigger} /></span>
			<span data-case="Popover {size} {kind}"><Popover {size} label="Account" {trigger}>panel</Popover></span>
			<span data-case="Button {size} {kind}"><Button {size}>{@render trigger()}</Button></span>
			<span data-case="Toggle {size} {kind}"><Toggle {size}>{@render trigger()}</Toggle></span>
		{/each}
	</div>
{/each}
<div style="display: flex; width: 10rem"><span data-case="long" style="min-width: 0"><Popover size="sm" label="Account" trigger={cut}>panel</Popover></span></div>
