<script lang="ts">
	import Button from '../../src/lib/components/atoms/Button.svelte';
	import Icon from '../../src/lib/components/atoms/Icon.svelte';
	import Cluster from '../../src/lib/components/layouts/Cluster.svelte';
	import Stack from '../../src/lib/components/layouts/Stack.svelte';
	import ButtonGroup from '../../src/lib/components/molecules/ButtonGroup.svelte';
	import CodeBlock from '../../src/lib/components/molecules/CodeBlock.svelte';
	import Pagination from '../../src/lib/components/molecules/Pagination.svelte';
	import Prose from '../../src/lib/components/molecules/Prose.svelte';
	import PullToRefresh from '../../src/lib/components/molecules/PullToRefresh.svelte';
	import Toggle from '../../src/lib/components/molecules/Toggle.svelte';
	import ConversationFeed from '../../src/lib/components/organisms/ConversationFeed.svelte';
	import DataTable from '../../src/lib/components/organisms/DataTable.svelte';

	const long = 'const answer = compute(everything, that, could, possibly, be, needed, to, overflow, a, narrow, box);';
	const table = `<table><tbody><tr>${'<td>a rather wide cell</td>'.repeat(12)}</tr></tbody></table>`;
	const columns = Array.from({ length: 10 }, (_, i) => ({ key: `c${i}`, label: `A long column ${i}` }));
	let page = $state(6);
</script>

<div id="pager-end" style="width: 60rem"><Cluster justify="flex-end"><Pagination bind:page pageCount={12} showRange /></Cluster></div>
<div id="pager-row" style="width: 60rem; display: flex; justify-content: space-between"><span>412 rows</span><Pagination bind:page pageCount={12} size="sm" /></div>
<div id="pager-stack" style="width: 60rem"><Stack align="flex-start"><Pagination bind:page pageCount={12} /></Stack></div>
<div id="pager-phone" style="width: 20rem"><Cluster justify="flex-end"><Pagination bind:page pageCount={12} /></Cluster></div>
<div id="pager-tight" style="width: 20rem; display: flex"><span style="flex: none; width: 6rem">412 rows</span><Pagination bind:page pageCount={12} /></div>
<div id="pager-grow" style="width: 60rem; display: flex"><Pagination grow bind:page pageCount={12} /></div>

{#snippet labelled()}
	<Button><Icon name="play" /><span data-label>Launch now</span></Button>
	<Button><Icon name="edit" /><span data-label>Edit draft</span></Button>
	<Button variant="danger"><Icon name="trash" /><span data-label>Discard</span></Button>
{/snippet}
<div id="group-icons" style="width: 14rem"><ButtonGroup label="Draft">{@render labelled()}</ButtonGroup></div>
<div id="group-text" style="width: 14rem"><ButtonGroup label="Release"><Button>Publish everywhere</Button><Button>Schedule for later</Button><Button>Cancel</Button></ButtonGroup></div>
<div id="group-never" style="width: 14rem"><ButtonGroup label="Draft" collapseLabels="never">{@render labelled()}</ButtonGroup></div>
<div id="group-wide" style="width: 60rem"><ButtonGroup label="Draft">{@render labelled()}</ButtonGroup></div>

<div id="toggles">
	<Toggle><Icon name="edit" />Edit</Toggle>
	<Toggle aria-label="Edit"><Icon name="edit" /></Toggle>
	<Toggle>Edit<Icon name="edit" /></Toggle>
</div>

<div id="code" style="width: 14rem"><CodeBlock code={long} lang="ts" /></div>
<div id="code-fits" style="width: 60rem"><CodeBlock code="ok" lang="ts" /></div>
<div id="prose" style="width: 14rem"><Prose html={`<pre><code>${long}</code></pre>${table}`} /></div>
<div id="ptr"><PullToRefresh style="height: 6rem"><div style="height: 30rem">rows</div></PullToRefresh></div>
<div id="feed" style="height: 8rem; display: flex; flex-direction: column">
	<ConversationFeed items={Array.from({ length: 30 }, (_, i) => i)} key={(i) => String(i)}>
		{#snippet item(i)}<p>Message {i}</p>{/snippet}
	</ConversationFeed>
</div>
<div id="table" style="width: 20rem"><DataTable {columns} rows={[{}]} rowKey={() => 'a'} /></div>
