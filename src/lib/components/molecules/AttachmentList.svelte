<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// Removable file chips; narrow containers (or `tiles`) collapse each file to a
	// tile whose Popover carries name, size and Remove. A Tooltip would not open on
	// iOS, where tapping never focuses a button. Both variants render and a
	// container query hides one with `display: none`, keeping it out of the tab order.
	import { untrack } from 'svelte';
	import Badge from '#lib/components/atoms/Badge.svelte';
	import Button from '#lib/components/atoms/Button.svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import Progress from '#lib/components/atoms/Progress.svelte';
	import Text from '#lib/components/atoms/Text.svelte';
	import Popover from '#lib/components/molecules/Popover.svelte';

	export type Attachment = { name: string; size?: number; type?: string; url?: string };
	/** How far the upload of a file is. `value` runs from 0 to 1. A file without
	 *  one has arrived, or was never on its way. */
	export type AttachmentProgress = { state: 'waiting' | 'uploading' | 'failed'; value?: number };

	let {
		files,
		onremove,
		onopen,
		progress,
		onretry,
		tiles = 'auto',
		numbered = false,
		removeLabel = kitLabel('remove'),
		openLabel = kitLabel('open'),
		retryLabel = kitLabel('retry'),
		class: klass = '',
		style: styleProp = ''
	}: {
		files: (File | Attachment)[];
		onremove?: (index: number) => void;
		/** Makes the chip name a button and adds a preview + Open action to the tile popover. */
		onopen?: (index: number) => void;
		/** Draws a thin bar at the lower edge of a file that is being uploaded. */
		progress?: (file: File | Attachment, index: number) => AttachmentProgress | undefined;
		/** Makes a failed file a button that tries its upload again. */
		onretry?: (index: number) => void;
		/** `auto` switches to tiles when the list is at most 30rem wide. */
		tiles?: boolean | 'auto';
		/** Shows each file's 1-based position, matching `[#N]` markers in a prompt. */
		numbered?: boolean;
		removeLabel?: string;
		openLabel?: string;
		retryLabel?: string;
		class?: string;
		style?: string;
	} = $props();

	function fmt(size: number | undefined): string {
		if (size === undefined) return '';
		if (size < 1024) return `${size} B`;
		if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
		return `${(size / 1024 / 1024).toFixed(1)} MB`;
	}

	function isImage(f: File | Attachment): boolean {
		return !!f.type?.startsWith('image/');
	}

	let objectUrls = $state<Map<File, string>>(new Map());

	$effect(() => {
		const prev = untrack(() => objectUrls);
		const next = new Map<File, string>();
		for (const f of files) {
			if (!(f instanceof File) || !isImage(f)) continue;
			next.set(f, prev.get(f) ?? URL.createObjectURL(f));
		}
		for (const [f, url] of prev) if (!next.has(f)) URL.revokeObjectURL(url);
		objectUrls = next;
	});

	$effect(() => () => {
		for (const url of untrack(() => objectUrls).values()) URL.revokeObjectURL(url);
	});

	const failed = (p: AttachmentProgress | undefined): boolean => p?.state === 'failed';

	const TAIL = 12;

	/** Chips clip the head and keep the tail, where look-alike names (macOS
	 *  screenshots) differ. */
	function split(name: string): [string, string] {
		const chars = [...name];
		if (chars.length <= TAIL + 4) return [name, ''];
		return [chars.slice(0, -TAIL).join(''), chars.slice(-TAIL).join('')];
	}

	function thumb(f: File | Attachment): string | undefined {
		if (!isImage(f)) return undefined;
		return f instanceof File ? objectUrls.get(f) : f.url;
	}
</script>

{#snippet bar(f: File | Attachment, p: AttachmentProgress | undefined)}
	{#if p}
		<span class="bar">
			<Progress size="sm" value={p.value ?? 0} max={1} tone={failed(p) ? 'danger' : 'accent'} label={f.name} />
		</span>
	{/if}
{/snippet}

{#if files.length}
	<ul
		data-tsu="AttachmentList"
		class="attachments {klass}"
		class:auto={tiles === 'auto'}
		class:tiles={tiles === true}
		style={styleProp}
		style:contain-intrinsic-inline-size={tiles === 'auto' ? `calc(${Math.min(files.length, 6)} * (var(--box-lg) + var(--sp-1)) - var(--sp-1))` : undefined}
	>
		{#each files as f, i (`${f.name}-${i}`)}
			{@const p = progress?.(f, i)}
			{@const retry = failed(p) && onretry ? () => onretry(i) : undefined}
			{#snippet label(f: File | Attachment)}
				{@const [head, tail] = split(f.name)}
				<span class="head">{head}</span>{#if tail}<span class="tail">{tail}</span>{/if}
				{#if f.size !== undefined}<span class="size">{fmt(f.size)}</span>{/if}
			{/snippet}
			{#if tiles !== true}
				<li class="chip" class:failed={failed(p)}>
					<Badge
						mono
						truncate
						maxWidth="16rem"
						removable={!!onremove}
						onremove={() => onremove?.(i)}
						actionLabel="{removeLabel} {f.name}"
						title={f.name}
					>
						{@const src = thumb(f)}
						{#if numbered}<span class="num">{i + 1}</span>{/if}
						{#if src}<img class="mini" {src} alt="" />{/if}
						{#if retry}
							<!-- tsumikit-lint-ignore no-raw-control -- the file name itself tries again, without button chrome -->
							<button type="button" class="open" title={retryLabel} aria-label="{retryLabel} {f.name}" onclick={retry}>
								<Icon name="retry" class="again" />
								{@render label(f)}
							</button>
						{:else if onopen}
							<!-- tsumikit-lint-ignore no-raw-control -- the file name itself is the open target, without button chrome -->
							<button type="button" class="open" title={openLabel} onclick={() => onopen?.(i)}>
								{@render label(f)}
							</button>
						{:else}
							<span class="name">{@render label(f)}</span>
						{/if}
					</Badge>
					{@render bar(f, p)}
				</li>
			{/if}
			{#if tiles !== false}
				<li class="tile" class:failed={failed(p)}>
					<!-- A failed file tries again on the same tap that opens its panel, where Remove is. -->
					<Popover
						label={`${retry ? `${retryLabel} ` : ''}${numbered ? `${i + 1}. ` : ''}${f.name}`}
						box="lg"
						placement="top-start"
						onopen={retry}
					>
						{#snippet trigger()}
							{@const src = thumb(f)}
							<span class="face">
								{#if retry}
									<Icon name="retry" style="font-size: var(--icon-lg)" />
								{:else if src}
									<img class="thumb" {src} alt="" />
								{:else}
									<Icon name={isImage(f) ? 'image' : 'file'} style="font-size: var(--icon-lg)" />
								{/if}
								{#if numbered}<span class="num tile-num">{i + 1}</span>{/if}
								{@render bar(f, p)}
							</span>
						{/snippet}
						{#snippet children({ close })}
							<div class="detail">
								<div class="detail-head">
									<Text variant="code" size="sm" class="detail-name">{f.name}</Text>
									{#if onremove}
										<Button
											variant="ghost"
											box="sm"
											hoverDanger
											aria-label={removeLabel}
											title={removeLabel}
											onclick={() => {
												close();
												onremove?.(i);
											}}
										>
											<Icon name="trash" style="font-size: var(--control-icon-sm)" />
										</Button>
									{/if}
								</div>
								{#if f.size !== undefined}<Text size="xs" tone="faint">{fmt(f.size)}</Text>{/if}
								{#if onopen}
									{@const src = thumb(f)}
									{#if src}
										<!-- tsumikit-lint-ignore no-raw-control -- the thumbnail image itself is the open target -->
										<button
											type="button"
											class="preview"
											title={openLabel}
											onclick={() => {
												close();
												onopen?.(i);
											}}
										>
											<img {src} alt="" />
										</button>
									{/if}
									<Button
										size="sm"
										onclick={() => {
											close();
											onopen?.(i);
										}}
									>
										{openLabel}
									</Button>
								{/if}
							</div>
						{/snippet}
					</Popover>
				</li>
			{/if}
		{/each}
	</ul>
{/if}

<style>
	.attachments {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (pointer: coarse) {
		.attachments {
			row-gap: var(--sp-3);
		}
	}
	/* As wide as its first tiles where the parent shrinks to fit. */
	.attachments.auto {
		container-type: inline-size;
		min-width: 0;
	}
	.size {
		margin-inline-start: var(--sp-1);
		color: var(--text-muted);
	}
	li {
		display: flex;
		min-width: 0;
	}
	.auto .tile {
		display: none;
	}
	@container (max-width: 30rem) {
		.auto .chip {
			display: none;
		}
		.auto .tile {
			display: flex;
		}
	}
	.thumb {
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: var(--r-sm);
	}
	.detail {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--sp-1);
		padding: var(--sp-1);
		max-width: 16rem;
	}
	.detail-head {
		display: flex;
		align-items: flex-start;
		gap: var(--sp-2);
		width: 100%;
	}
	.detail-head > :global(button) {
		flex: none;
		margin-inline-start: auto;
	}
	.detail :global(.detail-name) {
		overflow-wrap: anywhere;
	}
	.chip :global(.action) {
		align-self: stretch;
	}
	.chip :global(.clip) {
		display: inline-flex;
		align-self: stretch;
		align-items: center;
		gap: var(--sp-1);
		overflow: visible;
	}
	.name,
	.open {
		display: inline-flex;
		align-items: baseline;
		min-width: 0;
		white-space: nowrap;
	}
	.head {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tail,
	.size {
		flex: none;
	}
	.open {
		position: relative;
		align-self: stretch;
		align-items: center;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	@media (hover: hover) and (pointer: fine) {
		.open:hover {
			text-decoration: underline;
		}
	}
	@media (pointer: coarse) {
		.open::before {
			content: '';
			position: absolute;
			inset-block: var(--touch-slab-block-bordered);
			inset-inline-start: var(--touch-slab-inline);
			inset-inline-end: 0;
		}
	}
	.open:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
		border-radius: var(--r-xs);
	}
	.chip {
		position: relative;
	}
	.bar {
		position: absolute;
		inset-inline: var(--sp-3);
		bottom: var(--edge-width);
		pointer-events: none;
	}
	.bar :global([data-tsu='Progress']) {
		height: 0.1875rem;
	}
	/* The chip has the track's own colour: without this an empty bar can't be seen. */
	.chip .bar :global([data-tsu='Progress']) {
		background: color-mix(in srgb, var(--border-strong) 55%, transparent);
	}
	.open :global(.again) {
		flex: none;
		margin-inline-end: var(--sp-1);
		color: var(--danger);
	}
	.tile .bar {
		inset-inline: var(--sp-1);
		bottom: var(--sp-1);
	}
	li.tile :global(.pop-trigger) {
		padding: 0;
		border-color: var(--border-strong);
		background: var(--bg);
	}
	li.tile.failed :global(.pop-trigger) {
		border-color: var(--danger);
		color: var(--danger);
	}
	@media (hover: hover) and (pointer: fine) {
		li.tile :global(.pop-trigger:hover:not(:disabled)) {
			background: var(--bg-elevated-2);
		}
	}
	.mini {
		flex: none;
		width: 1.25em;
		height: 1.25em;
		object-fit: cover;
		border-radius: var(--r-sm);
	}
	.num {
		flex: none;
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-none);
		color: var(--text-muted);
	}
	.face {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
	}
	.tile-num {
		position: absolute;
		top: -0.35em;
		right: -0.35em;
		min-width: 1.4em;
		padding: 0 var(--sp-1);
		border: var(--edge-width) solid var(--surface-edge-strong);
		border-radius: var(--r-pill);
		background: var(--bg);
		color: var(--text);
		text-align: center;
	}
	.preview {
		display: block;
		padding: 0;
		border: var(--edge-width) solid var(--surface-edge);
		border-radius: var(--r-md);
		background: none;
		cursor: pointer;
		overflow: hidden;
		line-height: 0;
	}
	.preview:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
	}
	.preview img {
		display: block;
		max-width: 16rem;
		max-height: 16rem;
		object-fit: contain;
	}
</style>
