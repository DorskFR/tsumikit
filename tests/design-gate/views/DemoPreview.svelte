<script lang="ts">
	import type { Component } from 'svelte';

	type Meta = { layout?: string; height?: string; resizable?: boolean };
	let {
		view: View,
		exports,
		props = {}
	}: { view: Component<Record<string, unknown>>; exports: { meta?: Meta }; props?: Record<string, unknown> } = $props();

	const meta = $derived(exports.meta ?? {});
	const layout = $derived(meta.layout ?? 'row');
	const previewStyle = $derived(meta.height ? `--example-h: ${meta.height}` : '');
</script>

<div class="example__preview example__preview--{layout}" class:example__preview--resizable={meta.resizable} style={previewStyle}>
	<View {...props} />
</div>

<style>
	.example__preview {
		--example-h: auto;
		padding: var(--sp-4);
		min-height: var(--example-h);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-3);
		background: var(--bg);
	}
	.example__preview--stack {
		flex-direction: column;
		align-items: stretch;
		flex-wrap: nowrap;
	}
	.example__preview--grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
		align-items: start;
	}
	.example__preview--center {
		justify-content: center;
		min-height: max(var(--example-h), 8rem);
	}
	.example__preview--frame {
		display: block;
		padding: 0;
		height: var(--example-h);
		overflow: auto;
		container: main / inline-size;
	}
	.example__preview--resizable {
		resize: horizontal;
		overflow: auto;
		max-width: 100%;
		min-width: 12rem;
		border-right: 1px dashed var(--border);
	}
</style>
