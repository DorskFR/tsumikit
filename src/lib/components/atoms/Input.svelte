<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	import type { ControlSize } from '#lib/size.js';
	// Text input primitive. Owns its styling from theme tokens; supports
	// `bind:value` and passes through every native <input> attribute. `mono`
	// switches to the monospace family (paths, tokens, env values). A wrapper is
	// rendered only for `icon` / `clearable` and for an ungrouped `sm` field, whose
	// wrapper carries the touch hit slab; the bare <input> DOM stays as-is otherwise.
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon, { type IconName } from '#lib/components/atoms/Icon.svelte';
	import { getFieldContext, warnUnlabelled } from '#lib/field-context.js';
	import { getInputGroupContext, inputGroupPadding } from '#lib/input-group-context.js';
	import { isComposing } from '#lib/ime.js';
	import { controlValidity } from '#lib/user-validity.svelte.js';

	// `size` shadows the native char-width attribute (unused in token-sized
	// layouts) to expose a height preset instead.
	type Props = Omit<HTMLInputAttributes, 'size' | 'onsubmit'> & {
		mono?: boolean;
		size?: ControlSize;
		/** Fill the available width of a flex/Cluster row (flex: 1) instead of
		 *  needing a raw `style="flex:1"` at the call-site. */
		grow?: boolean;
		/** Error state: danger border + aria-invalid (also styles if a consumer
		 *  sets aria-invalid directly). */
		invalid?: boolean;
		/** Leading icon, inset inside the control. */
		icon?: IconName;
		/** Trailing clear (✕) button shown while the value is non-empty. */
		clearable?: boolean;
		onclear?: () => void;
		clearLabel?: string;
		shape?: 'square' | 'pill';
		/** Fixed width (also `flex: none` so flex rows don't stretch it). */
		width?: string;
		/** Fires with the current value on Enter. */
		onenter?: (value: string) => void;
		/** Alias of `onenter`; both fire when given. */
		onsubmit?: (value: string) => void;
		id?: string;
		'aria-describedby'?: string | null;
		'aria-invalid'?: HTMLInputAttributes['aria-invalid'];
		class?: string;
		value?: HTMLInputAttributes['value'];
		el?: HTMLInputElement | null;
	};

	let {
		mono = false,
		size,
		grow = false,
		invalid = false,
		disabled = false,
		icon,
		clearable = false,
		onclear,
		clearLabel = kitLabel('clear'),
		shape = 'square',
		width,
		onenter,
		onsubmit,
		onkeydown,
		id,
		'aria-describedby': ariaDescribedby,
		'aria-invalid': ariaInvalid,
		class: klass = '',
		value = $bindable(),
		el = $bindable(null),
		...rest
	}: Props = $props();

	const field = getFieldContext();
	const group = getInputGroupContext();
	const sizeEff = $derived(size ?? group?.size ?? 'md');
	const pad = $derived(group && inputGroupPadding(group));
	const validity = controlValidity(field, () => value);
	const isInvalid = $derived(invalid || !!field?.invalid || !!group?.invalid || validity.invalid);
	const isDisabled = $derived(disabled || !!group?.disabled);

	$effect(() => warnUnlabelled(el, 'Input'));

	const slab = $derived(sizeEff === 'sm' && !group);
	const wrapped = $derived(!!icon || clearable || slab);

	function focusFromSlab(e: MouseEvent) {
		if (e.target === e.currentTarget && !isDisabled) el?.focus();
	}

	function handleKeydown(e: KeyboardEvent & { currentTarget: EventTarget & HTMLInputElement }) {
		onkeydown?.(e);
		if (e.key !== 'Enter' || e.defaultPrevented || isComposing(e)) return;
		onenter?.(String(value ?? ''));
		onsubmit?.(String(value ?? ''));
	}

	function clear() {
		value = '';
		if (el) {
			el.value = '';
			el.dispatchEvent(new Event('input', { bubbles: true }));
		}
		onclear?.();
		el?.focus();
	}
</script>

{#snippet control()}
	<input
		bind:this={el}
		data-tsu="Input"
		class="input {klass}"
		class:mono
		class:input-sm={sizeEff === 'sm'}
		class:input-lg={sizeEff === 'lg'}
		class:grouped={!!group}
		class:input-grow={grow}
		class:input-fixed={!!width && !wrapped}
		class:input-pill={shape === 'pill'}
		class:has-icon={!!icon}
		class:has-clear={clearable}
		style:width={wrapped ? undefined : width}
		style:padding-inline-start={pad?.start}
		style:padding-inline-end={pad?.end}
		bind:value
		{@attach validity.attach}
		{...rest}
		placeholder={rest.placeholder ?? (field ? ' ' : undefined)}
		disabled={isDisabled}
		onkeydown={onenter || onsubmit || onkeydown ? handleKeydown : undefined}
		id={id ?? field?.id}
		aria-describedby={ariaDescribedby ?? field?.describedBy}
		aria-invalid={ariaInvalid ?? (isInvalid ? 'true' : undefined)}
	/>
{/snippet}

{#if wrapped}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="input-wrap"
		data-part="wrap"
		class:slab
		onclick={slab ? focusFromSlab : undefined}
		class:input-grow={grow}
		class:input-fixed={!!width}
		style:width
	>
		{#if icon}<span class="input-icon"><Icon name={icon} /></span>{/if}
		{@render control()}
		{#if clearable && value && !isDisabled && !rest.readonly}
			<button type="button" class="input-clear" aria-label={clearLabel} onclick={clear}>
				<Icon name="x" />
			</button>
		{/if}
	</div>
{:else}
	{@render control()}
{/if}

<style>
	.input {
		width: 100%;
		min-height: var(--control-height-default);
		padding: var(--sp-2) var(--control-px-md);
		font-size: var(--control-fs-md);
		line-height: var(--lh-tight);
		background: var(--control-fill);
		border: var(--edge-width) solid var(--control-edge);
		border-radius: var(--r-md);
		box-shadow: var(--control-shadow);
		color: var(--text);
		transition: border-color var(--dur-fast) ease;
	}
	.input:focus {
		outline: none;
		border-color: var(--accent);
	}
	.input:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset);
		box-shadow: var(--control-shadow), var(--focus-glow);
	}
	.input::placeholder {
		color: var(--text-faint);
		opacity: 1;
	}
	.input:disabled {
		opacity: var(--disabled-opacity);
		cursor: not-allowed;
	}
	.input-sm {
		min-height: var(--control-height-compact);
		padding: var(--sp-1) var(--control-px-sm);
		font-size: var(--control-fs-sm);
	}
	.input-lg {
		min-height: var(--control-height-large);
		padding: var(--sp-3) var(--control-px-lg);
		font-size: var(--control-fs-lg);
	}
	/* iOS auto-zooms any field under 16px on focus; on touch the size modifiers
	   carry their difference through padding and height alone. */
	@media (pointer: coarse) {
		.input {
			font-size: max(16px, var(--control-fs-md));
		}
		.input-sm {
			font-size: max(16px, var(--control-fs-sm));
		}
		.input-lg {
			font-size: max(16px, var(--control-fs-lg));
		}
		.input-wrap.slab {
			isolation: isolate;
		}
		.input-wrap.slab::before {
			content: '';
			position: absolute;
			z-index: -1;
			inset-block: var(--touch-slab-block);
			inset-inline: 0;
		}
	}
	.input-grow {
		flex: 1 1 0;
		width: auto;
		min-width: 0;
	}
	.input-fixed {
		flex: none;
	}
	.input-pill {
		border-radius: var(--r-pill);
		padding-inline: var(--sp-4);
	}
	.input:is([aria-invalid='true'], :user-invalid) {
		border-color: var(--danger);
	}
	.input:is([aria-invalid='true'], :user-invalid):focus {
		border-color: var(--danger);
	}
	/* Focus bloom: a solid ring whose soft halo swells, then settles to a quieter glow. */
	.input:not(.grouped):focus:not(:global([data-fx-focus='none']) *),
	:global(:is([data-fx-focus='bloom'], [data-fx-focus='label'])) .input:not(.grouped):focus:not(:global(:is([data-fx-focus='bloom'], [data-fx-focus='label']) [data-fx-focus='none']) *) {
		outline: var(--focus-ring-width) solid var(--accent);
		outline-offset: 0;
		box-shadow:
			var(--control-shadow),
			0 0 0 var(--focus-ring-width) var(--accent),
			0 0 16px 2px color-mix(in srgb, var(--accent) 24%, transparent);
		animation: focus-bloom var(--dur-fast) var(--ease-out);
	}
	.input:is([aria-invalid='true'], :user-invalid):not(.grouped):focus:not(:global([data-fx-focus='none']) *),
	:global(:is([data-fx-focus='bloom'], [data-fx-focus='label'])) .input:is([aria-invalid='true'], :user-invalid):not(.grouped):focus:not(:global(:is([data-fx-focus='bloom'], [data-fx-focus='label']) [data-fx-focus='none']) *) {
		outline-color: var(--danger);
		box-shadow:
			var(--control-shadow),
			0 0 0 var(--focus-ring-width) var(--danger),
			0 0 16px 2px color-mix(in srgb, var(--danger) 24%, transparent);
		animation-name: focus-bloom-danger;
	}
	@keyframes focus-bloom {
		0% {
			box-shadow:
				var(--control-shadow),
				0 0 0 0 transparent,
				0 0 0 0 transparent;
		}
		45% {
			box-shadow:
				var(--control-shadow),
				0 0 0 calc(var(--focus-ring-width) + 1px) var(--accent),
				0 0 20px 4px color-mix(in srgb, var(--accent) 32%, transparent);
		}
	}
	@keyframes focus-bloom-danger {
		0% {
			box-shadow:
				var(--control-shadow),
				0 0 0 0 transparent,
				0 0 0 0 transparent;
		}
		45% {
			box-shadow:
				var(--control-shadow),
				0 0 0 calc(var(--focus-ring-width) + 1px) var(--danger),
				0 0 20px 4px color-mix(in srgb, var(--danger) 32%, transparent);
		}
	}
	/* Inside an InputGroup the group draws the focus ring, dims the whole group
	   and hands the field an inline padding that clears the overlaid adornments. */
	.input.grouped {
		width: 100%;
		border-radius: var(--r-md);
	}
	.input.grouped:focus-visible {
		outline: none;
		box-shadow: var(--control-shadow);
	}
	.input.grouped:disabled {
		opacity: 1;
	}
	.mono {
		font-family: var(--font-numeric);
		font-variant-numeric: tabular-nums;
	}

	.input-wrap {
		position: relative;
		display: flex;
		align-items: center;
		width: 100%;
	}
	.input-wrap .input {
		width: 100%;
	}
	/* The wrap dims as one so the icon and the clear button fade with the field. */
	.input-wrap:has(.input:disabled) {
		opacity: var(--disabled-opacity);
	}
	.input-wrap .input:disabled {
		opacity: 1;
	}
	.has-icon {
		padding-inline-start: max(var(--sp-10), calc(var(--control-px-md) + var(--control-icon-md) + var(--sp-2)));
	}
	.has-clear {
		padding-inline-end: max(var(--sp-10), calc(var(--control-px-md) + var(--control-icon-md) + var(--sp-2)));
	}
	.input-sm.has-icon {
		padding-inline-start: max(var(--sp-8), calc(var(--control-px-md) + var(--control-icon-sm) + var(--sp-1)));
	}
	.input-sm.has-clear {
		padding-inline-end: max(var(--sp-8), calc(var(--control-px-md) + var(--control-icon-sm) + var(--sp-1)));
	}
	.input-lg.has-icon {
		padding-inline-start: max(var(--sp-10), calc(var(--control-px-md) + var(--control-icon-lg) + var(--sp-2)));
	}
	.input-lg.has-clear {
		padding-inline-end: max(var(--sp-10), calc(var(--control-px-md) + var(--control-icon-lg) + var(--sp-2)));
	}
	.input-icon,
	.input-clear {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		font-size: var(--control-icon-md);
		color: var(--text-faint);
		pointer-events: none;
	}
	.input-wrap:has(.input-sm) :is(.input-icon, .input-clear) {
		font-size: var(--control-icon-sm);
	}
	.input-wrap:has(.input-lg) :is(.input-icon, .input-clear) {
		font-size: var(--control-icon-lg);
	}
	.input-icon {
		left: var(--control-px-md);
	}
	.input-clear {
		right: var(--sp-2);
		pointer-events: auto;
		border: 0;
		background: transparent;
		padding: 0 var(--sp-1);
		cursor: pointer;
		border-radius: var(--r-sm);
		transition:
			color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			scale var(--dur-fast) var(--ease-out);
	}
	@starting-style {
		.input-clear {
			opacity: 0;
		}
	}
	.input-clear:focus-visible {
		color: var(--text);
		outline: var(--focus-ring);
		outline-offset: var(--focus-ring-offset-inset);
	}
	.input-clear:active {
		transition:
			color var(--dur-fast) ease,
			opacity var(--dur-fast) ease,
			scale var(--dur-press) var(--ease-out);
		scale: var(--press-scale-sm);
	}
	@media (hover: hover) and (pointer: fine) {
		.input:hover:not(:disabled, :focus, [aria-invalid='true'], :user-invalid) {
			border-color: var(--control-edge-hover);
		}
		.input-clear:hover {
			color: var(--text);
		}
	}
</style>
