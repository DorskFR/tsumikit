<script lang="ts">
	import { ActionBar, Artwork, AttachmentList, Button, Cluster, DataTable, DetailHeader, MasterDetail, NavBar, Pagination, ResizablePanel, Toolbar } from '../../src/lib/index.js';

	let { name }: { name: string } = $props();
	const noop = () => {};
	const items = ['Documents', 'Activity', 'Duplicates', 'Scan', 'Settings'].map((label, i) => ({ href: `#${label}`, label, icon: 'home' as const, current: i === 0 }));
	const primary = { id: 'play', label: 'Play episode', onselect: noop };
	const secondary = [{ id: 'like', label: 'Like', icon: 'heart' as const, onselect: noop }, { id: 'share', label: 'Share', icon: 'share' as const, onselect: noop }];
	const files = [{ name: 'report.pdf', size: 1200 }, { name: 'photo.png', size: 5000 }];
</script>

{#if name === 'NavBar'}<NavBar {items} label="Main" orientation="inline" labels="full" />
{:else if name === 'NavBar stacked'}<NavBar {items} label="Main" />
{:else if name === 'Pagination'}<Pagination page={3} pageCount={12} />
{:else if name === 'ActionBar'}<ActionBar label="Episode" {primary} {secondary} />
{:else if name === 'DetailHeader'}<DetailHeader title="Night drive" subtitle="An artist" {primary} {secondary} />
{:else if name === 'AttachmentList'}<AttachmentList {files} tiles="auto" onremove={noop} />
{:else if name === 'Artwork'}<Artwork alt="Night drive" />
{:else if name === 'Toolbar'}<Toolbar label="Edit"><Button>Bold</Button><Button>Italic</Button></Toolbar>
{:else if name === 'Cluster stackAt'}<Cluster stackAt="sm"><Button>Save</Button><Button>Cancel</Button></Cluster>
{:else if name === 'DataTable'}<DataTable columns={[{ key: 'a', label: 'Name' }]} rows={[{ a: 'x' }]} rowKey={() => 'x'} />
{:else if name === 'DataTable stack'}<DataTable responsive="stack" columns={[{ key: 'a', label: 'Name' }]} rows={[{ a: 'x' }]} rowKey={() => 'x'} />
{:else if name === 'MasterDetail'}<MasterDetail>{#snippet list()}<p>List</p>{/snippet}{#snippet detail()}<p>Detail</p>{/snippet}</MasterDetail>
{:else if name === 'ResizablePanel'}<ResizablePanel label="Side">{#snippet panel()}<p>Panel</p>{/snippet}<p>Main</p></ResizablePanel>
{/if}
