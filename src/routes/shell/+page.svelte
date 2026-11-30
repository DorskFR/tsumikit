<script lang="ts">
	import {
		AppShell,
		NavItem,
		NavSection,
		Container,
		Heading,
		Text,
		Badge,
		Button,
		Icon,
		Link,
		ThemePicker,
		Card,
		Stack,
		Cluster,
		AutoGrid,
		ResizablePanel,
		type IconName
	} from '#lib';
	import { resolve } from '$app/paths';

	type NavLink = {
		id: string;
		label: string;
		icon: IconName;
		badge?: string | number;
		badgeTone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'info';
	};
	const navGroups: { label?: string; items: NavLink[] }[] = [
		{
			items: [
				{ id: 'overview', label: 'Overview', icon: 'info' },
				{ id: 'activity', label: 'Activity', icon: 'live', badge: 38 }
			]
		},
		{
			label: 'Library',
			items: [
				{ id: 'files', label: 'Files', icon: 'folder', badge: 12 },
				{ id: 'starred', label: 'Starred', icon: 'star', badge: 4, badgeTone: 'warn' }
			]
		},
		{
			label: 'System',
			items: [{ id: 'settings', label: 'Settings', icon: 'settings' }]
		}
	];
	let active = $state('overview');
	const allItems = navGroups.flatMap((g) => g.items);
	let drawerOpen = $state(false);
	let navOpen = $state(false);
	let panelWidth = $state<number>();
	let panelResizing = $state(false);
	const files = ['src/lib/index.ts', 'src/routes/+page.svelte', 'README.md'];
</script>

<AppShell bind:open={navOpen} resizableSidebar minSidebar={64} maxSidebar={320} sidebarWidthKey="tsumikit-shell-sidebar">
	{#snippet header()}
		<Heading level={1} size="md">AppShell</Heading>
		<Badge tone="info">demo</Badge>
		<div class="spacer"></div>
		<Link href={resolve('')} class="cq-hide">← Showcase</Link>
		<ThemePicker />
	{/snippet}

	{#snippet sidebar()}
		<nav class="nav">
			{#each navGroups as group (group.label ?? 'top')}
				<NavSection label={group.label}>
					{#each group.items as item (item.id)}
						<NavItem
							icon={item.icon}
							label={item.label}
							badge={item.badge}
							badgeTone={item.badgeTone}
							href="#{item.id}"
							active={active === item.id}
							onclick={() => (active = item.id)}
						/>
					{/each}
				</NavSection>
			{/each}
		</nav>
	{/snippet}

	{#snippet footer()}
		<Text variant="caption" tone="faint">@dorsk/tsumikit · AppShell example</Text>
	{/snippet}

	<Container pad>
		{#each allItems as item (item.id)}<span id={item.id}></span>{/each}
		<Stack>
			<Heading level={2}>{allItems.find((n) => n.id === active)?.label}</Heading>
			<Text variant="body" tone="muted">
				Drag the sidebar's right edge: below ~8rem the nav collapses to an icon
				rail (a <code>sidebar</code> container query — no JS state). On a narrow
				screen the sidebar becomes an overlay drawer that closes when you tap one of
				its links (<code>closeOnNavigate</code>); its state is bindable
				(<code>bind:open</code>, here <code>navOpen = {navOpen}</code>). The toolbar below reacts to
				the <em>main</em> container width (which shrinks as you widen the sidebar),
				not the viewport — widen the sidebar and the buttons drop their labels.
			</Text>

			<!-- Container-responsive toolbar: buttons degrade to icon-only when the
			     MAIN container is tight. The labels are wrapped in .cq-hide. -->
			<Cluster>
				<Button variant="primary"><Icon name="plus" /> <span class="cq-hide">New file</span></Button>
				<Button><Icon name="download" /> <span class="cq-hide">Export</span></Button>
				<Button><Icon name="edit" /> <span class="cq-hide">Rename</span></Button>
				<Button variant="danger"><Icon name="trash" /> <span class="cq-hide">Delete</span></Button>
			</Cluster>

			<AutoGrid>
				{#each Array(4) as _, i (i)}
					<Card>
						<Heading level={3} size="md">Card {i + 1}</Heading>
						<Text variant="body" tone="muted">Grid reflows by available width (intrinsic auto-fit).</Text>
					</Card>
				{/each}
			</AutoGrid>

			<Heading level={2}>ResizablePanel</Heading>
			<Text variant="body" tone="muted">
				This embedded example places the panel on the right. Drag its edge or focus the separator
				and use the arrow keys, Home, or End. The bottom control collapses it to a usable rail.
				<code>onresizestart</code> / <code>onresize</code> / <code>onresizeend</code> report the drag,
				so an expensive panel body can idle while the width is in flux:
				<strong>{panelWidth ?? 260}px{panelResizing ? ' (resizing)' : ''}</strong>.
			</Text>
			<div class="panel-demo">
				<ResizablePanel
					side="right"
					label="Changed files"
					width={260}
					minWidth={180}
					maxWidth={420}
					widthKey="tsumikit-shell-files-panel"
					onresizestart={() => (panelResizing = true)}
					onresize={(w) => (panelWidth = w)}
					onresizeend={(w) => {
						panelResizing = false;
						panelWidth = w;
					}}
				>
					{#snippet panel()}
						<div class="file-panel">
							<Heading level={3} size="md">Changed files</Heading>
							{#each files as file (file)}
								<button type="button" class="file-row"><Icon name="file" /> {file}</button>
							{/each}
						</div>
					{/snippet}
					<div class="preview">
						<Text variant="caption" tone="faint">Preview</Text>
						<Heading level={3} size="md">Select a file to inspect its changes</Heading>
					</div>
				</ResizablePanel>
			</div>
			<Text variant="body" tone="muted">
				The same component as a drawer: <code>mode="overlay"</code> fixes it to the viewport edge
				with a scrim; Escape, the scrim or the edge control close it, and below 960px it spans the
				full width.
			</Text>
			<Cluster>
				<Button onclick={() => (drawerOpen = true)}>Open drawer</Button>
			</Cluster>
			<ResizablePanel
				mode="overlay"
				side="right"
				label="Inspector"
				width={420}
				minWidth={280}
				maxWidth="80vw"
				widthKey="tsumikit-shell-inspector"
				fullWidthBelow="960px"
				bind:open={drawerOpen}
			>
				{#snippet panel()}
					<div class="file-panel">
						<Heading level={3} size="md">Inspector</Heading>
						<Text variant="body" tone="muted">Drag the left edge to resize; press Escape to close.</Text>
						<Button onclick={() => (drawerOpen = false)}>Close</Button>
					</div>
				{/snippet}
			</ResizablePanel>
		</Stack>
	</Container>
</AppShell>

<style>
	.nav {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.panel-demo {
		display: grid;
		height: 22rem;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--r-md);
	}
	.file-panel,
	.preview {
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		padding: var(--sp-4);
	}
	.file-row {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		width: 100%;
		padding: var(--sp-2);
		color: var(--text-muted);
		font: inherit;
		font-size: var(--fs-sm);
		text-align: left;
		background: transparent;
		border: 0;
		border-radius: var(--r-sm);
		cursor: pointer;
	}
	.file-row:hover,
	.file-row:focus-visible {
		color: var(--text);
		background: var(--surface);
	}
	@media (pointer: coarse) {
		.file-row {
			min-height: var(--touch-target);
		}
	}
</style>
