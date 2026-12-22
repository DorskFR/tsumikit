<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// Form field wrapper: a label above a slotted control, with optional hint and
	// error text. Replaces the ad-hoc `<div class="field"><label class="label">`
	// markup. The label is a real <label for>; when `for` is omitted a generated
	// id is published via field context so the slotted control adopts it (plus
	// aria-describedby for hint/error and aria-invalid) automatically.
	// `layout="inline"` puts the label beside the control (fixed `labelWidth`
	// aligns a column of them); hint/error then follow the control on the row.
	import { type Snippet, untrack } from 'svelte';
	import Icon from '#lib/components/atoms/Icon.svelte';
	import { announce } from '#lib/announce.js';
	import { setFieldContext } from '#lib/field-context.js';

	let {
		label,
		for: forProp,
		hint,
		error,
		layout = 'stack',
		labelWidth,
		grow = false,
		shrink = true,
		class: klass = '',
		children
	}: {
		label?: string;
		for?: string;
		hint?: string | Snippet;
		error?: string;
		layout?: 'stack' | 'inline';
		/** Inline layout: fixed label column width. */
		labelWidth?: string;
		/** Fill the available width of a flex/Cluster row (flex: 1). */
		grow?: boolean;
		/** `false` pins the field (`flex: none`) in a row. */
		shrink?: boolean;
		class?: string;
		children?: Snippet;
	} = $props();

	const uid = $props.id();
	const forId = $derived(forProp ?? uid);
	const hintId = $derived(`${forId}-hint`);
	const errorId = $derived(`${forId}-err`);
	let nativeError = $state<string | null>(null);
	const shownError = $derived(error || nativeError || undefined);
	const describedBy = $derived(
		[hint ? hintId : null, shownError ? errorId : null].filter(Boolean).join(' ') || undefined
	);

	setFieldContext({
		get id() {
			return forId;
		},
		get describedBy() {
			return describedBy;
		},
		get invalid() {
			return !!shownError;
		},
		report(message) {
			nativeError = message;
		}
	});

	let root = $state<HTMLDivElement | null>(null);
	let prevError = untrack(() => shownError);
	$effect(() => {
		const message = shownError;
		const appeared = !!message && !prevError;
		prevError = message;
		if (appeared && root && !root.contains(document.activeElement)) announce(message);
	});
</script>

<div bind:this={root} class="field {klass}" class:field-grow={grow} class:field-no-shrink={!shrink} class:field-inline={layout === 'inline'} data-tsu="Field">
	{#if label}
		<label class="label" for={forId} style:width={labelWidth}><span class="label-text">{label}</span></label>
	{/if}
	{@render children?.()}
	{#if hint}
		<span class="hint" id={hintId}>{#if typeof hint === 'function'}{@render hint()}{:else}{hint}{/if}</span>
	{/if}
	{#if shownError}<span class="error" id={errorId}><Icon name="alert-circle" label={kitLabel('error')} /> {shownError}</span>{/if}
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		min-width: 0;
	}
	.field-grow {
		flex: 1 1 0;
		min-width: 0;
	}
	.field-no-shrink {
		flex: none;
	}
	.field-inline {
		flex-direction: row;
		align-items: center;
		gap: var(--sp-2);
	}
	.field-inline .label {
		flex: none;
	}
	.label {
		font-size: var(--fs-sm);
		font-weight: var(--fw-semibold);
		color: var(--text-muted);
	}
	.hint {
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.error {
		font-size: var(--fs-xs);
		color: var(--danger);
		& > :global(.icon) {
			vertical-align: -0.125em;
		}
	}

	/* Spring label: over a md text field the label rests inside the control and
	   springs into its top edge on focus or once filled. */
	:global([data-fx-focus='label']) .field:not(.field-inline):not(:global([data-fx-focus='label'] [data-fx-focus]:not([data-fx-focus='label'])) *):has(> .label + :global(input.input:not(.input-sm, .input-lg, .grouped)), > .label + :global(.textarea-wrap:not(.grouped) > .textarea:not(.textarea-sm, .textarea-lg))) {
		position: relative;
		& > .label {
			position: absolute;
			inset-block-start: 0;
			inset-inline-start: 0;
			z-index: 1;
			display: flex;
			align-items: center;
			max-width: 100%;
			height: 3.25rem;
			padding-inline: calc(var(--control-px-md) + var(--edge-width));
			font-size: var(--control-fs-md);
			pointer-events: none;
		}
		& .label-text {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			line-height: var(--lh-none);
			transform-origin: left center;
			transition-property: translate, scale, color;
			transition-duration: var(--dur-spring), var(--dur-spring), var(--dur-fast);
			transition-timing-function: var(--ease-spring-bounce), var(--ease-spring-bounce), ease;
		}
		& :global(:is(.input, .textarea)) {
			min-height: 3.25rem;
			padding-top: calc(var(--sp-6) - var(--sp-0-5));
			padding-bottom: calc(var(--sp-1) + var(--sp-0-5));
		}
		& :global(:is(.input, .textarea):not(:focus)::placeholder) {
			color: transparent;
		}
		& :global(:is(.input, .textarea):focus) {
			animation: none;
			box-shadow:
				var(--control-shadow),
				inset 0 -1px 0 var(--accent);
		}
		& :global(:is(.input, .textarea):is([aria-invalid='true'], :user-invalid):focus) {
			box-shadow:
				var(--control-shadow),
				inset 0 -1px 0 var(--danger);
		}
		&:has(:global(:is(.input, .textarea):is(:focus, :not(:placeholder-shown), :autofill))) .label-text {
			translate: 0 -0.7rem;
			scale: 0.78;
		}
		&:has(:global(:is(.input, .textarea):focus)) > .label {
			color: var(--accent);
		}
		&:has(:global(:is([aria-invalid='true'], :user-invalid))) > .label {
			color: var(--danger);
		}
	}
</style>
