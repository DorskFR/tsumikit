<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// One row of page actions: the primary, then the secondaries in priority
	// order, then a More menu holding the ones that do not fit. Which secondaries
	// sit inline is decided by container queries over a plan computed from the
	// declared actions, so a static render is already right at any width.
	import Button from '../atoms/Button.svelte';
	import Icon from '../atoms/Icon.svelte';
	import Toolbar from '../layouts/Toolbar.svelte';
	import IconButton from '../molecules/IconButton.svelte';
	import Menu, { type MenuItem } from '../molecules/Menu.svelte';
	import { checkActions, inlineAt, naturalWidth, planActions, type PageAction } from './action-plan.js';

	let {
		primary,
		secondary = [],
		label = kitLabel('actions'),
		moreLabel = kitLabel('more'),
		maxInline = 4,
		assumeWidth,
		class: klass = ''
	}: {
		primary?: PageAction;
		/** Highest priority first; the tail moves into More as the bar narrows. */
		secondary?: PageAction[];
		/** Accessible name of the toolbar; also names the region in duplicate-action errors. */
		label?: string;
		moreLabel?: string;
		/** Most secondaries shown inline, however wide the bar. */
		maxInline?: number;
		/** Lay out for this bar width (rem) instead of container queries: for static renderers without them. */
		assumeWidth?: number;
		class?: string;
	} = $props();

	const plan = $derived.by(() => {
		checkActions([primary, ...secondary], label, import.meta.env.DEV);
		return planActions(primary, secondary, { maxInline });
	});

	const fixed = $derived(assumeWidth === undefined ? undefined : inlineAt(plan, assumeWidth));
	const slotClass = (i: number) =>
		fixed === undefined ? `ab-from-${plan.inlineFrom[i]}` : i < fixed ? '' : 'ab-off';
	const moreClass = $derived(
		fixed === undefined ? `ab-until-${plan.moreUntil}` : fixed < secondary.length ? '' : 'ab-off'
	);

	const keyOf = (a: PageAction) => `${a.id}@${a.target ?? ''}`;

	let root = $state<HTMLDivElement | null>(null);
	let inline = $state<boolean[]>([]);

	$effect(() => {
		const node = root;
		void plan;
		if (!node || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => {
			inline = Array.from(node.querySelectorAll<HTMLElement>('[data-ab-slot]'), (slot) => {
				const shown = slot.getClientRects().length > 0;
				slot.toggleAttribute('data-overflow', !shown);
				return shown;
			});
		});
		ro.observe(node);
		return () => ro.disconnect();
	});

	const byKey = $derived(new Map(secondary.map((a) => [keyOf(a), a])));

	const items: MenuItem[] = $derived(
		secondary.flatMap((a, i): MenuItem[] => {
			if (inline[i]) return [];
			const item: MenuItem = {
				id: keyOf(a),
				label: a.label,
				icon: a.icon,
				danger: a.danger,
				disabled: a.disabled,
				attrs: { 'data-action': a.id, 'data-action-target': a.target }
			};
			if (a.href && !a.disabled) item.control = linkRow;
			else item.onselect = () => a.onselect?.();
			return [item];
		})
	);
</script>

{#snippet linkRow(item: MenuItem, { close }: { close: () => void })}
	{@const action = byKey.get(item.id ?? '')}
	<a
		class="ab-link"
		role="menuitem"
		tabindex="-1"
		href={action?.href}
		onclick={() => {
			close();
			action?.onselect?.();
		}}>{item.label}</a
	>
{/snippet}

<div bind:this={root} class="action-bar {klass}" data-tsu="ActionBar" style:contain-intrinsic-inline-size="{naturalWidth(primary, secondary, plan)}rem">
	<Toolbar {label}>
		{#if primary}
			<Button
				variant="primary"
				href={primary.href}
				disabled={primary.disabled}
				onclick={primary.onselect}
				data-action={primary.id}
				data-action-target={primary.target}
			>
				{#if primary.icon}<Icon name={primary.icon} />{/if}
				{primary.label}
			</Button>
		{/if}
		{#each secondary as action, i (keyOf(action))}
			{#if action.icon}
				<IconButton
					icon={action.icon}
					label={action.label}
					href={action.href}
					disabled={action.disabled}
					hoverDanger={action.danger}
					onclick={action.onselect}
					class={slotClass(i)}
					data-ab-slot=""
					data-action={action.id}
					data-action-target={action.target}
				/>
			{:else}
				<Button
					href={action.href}
					disabled={action.disabled}
					tone={action.danger ? 'danger' : 'none'}
					onclick={action.onselect}
					class="ab-text {slotClass(i)}"
					data-ab-slot=""
					data-action={action.id}
					data-action-target={action.target}>{action.label}</Button
				>
			{/if}
		{/each}
		{#if secondary.length}
			<Menu
				label={moreLabel}
				title={moreLabel}
				{items}
				placement="bottom-end"
				box="md"
				class={moreClass}
			>
				{#snippet trigger()}<Icon name="more" size={18} />{/snippet}
			</Menu>
		{/if}
	</Toolbar>
</div>

<style>
	.action-bar {
		container: action-bar / inline-size;
		min-width: 0;
	}
	.action-bar :global(.ab-text) {
		flex: none;
		white-space: nowrap;
	}
	.ab-link {
		flex: 1;
		min-width: 0;
		color: inherit;
		text-decoration: none;
		outline: none;
	}
	.ab-link::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.action-bar :global(.ab-off),
	.action-bar :global(.ab-from-26) {
		display: none;
	}
	@supports not (container-type: inline-size) {
		.action-bar :global([class*='ab-from-']) {
			display: none;
		}
	}
	@container action-bar (max-width: 3.999rem) {
		.action-bar :global(.ab-from-1) {
			display: none;
		}
	}
	@container action-bar (min-width: 4rem) {
		.action-bar :global(.ab-until-1) {
			display: none;
		}
	}
	@container action-bar (max-width: 5.999rem) {
		.action-bar :global(.ab-from-2) {
			display: none;
		}
	}
	@container action-bar (min-width: 6rem) {
		.action-bar :global(.ab-until-2) {
			display: none;
		}
	}
	@container action-bar (max-width: 7.999rem) {
		.action-bar :global(.ab-from-3) {
			display: none;
		}
	}
	@container action-bar (min-width: 8rem) {
		.action-bar :global(.ab-until-3) {
			display: none;
		}
	}
	@container action-bar (max-width: 9.999rem) {
		.action-bar :global(.ab-from-4) {
			display: none;
		}
	}
	@container action-bar (min-width: 10rem) {
		.action-bar :global(.ab-until-4) {
			display: none;
		}
	}
	@container action-bar (max-width: 11.999rem) {
		.action-bar :global(.ab-from-5) {
			display: none;
		}
	}
	@container action-bar (min-width: 12rem) {
		.action-bar :global(.ab-until-5) {
			display: none;
		}
	}
	@container action-bar (max-width: 13.999rem) {
		.action-bar :global(.ab-from-6) {
			display: none;
		}
	}
	@container action-bar (min-width: 14rem) {
		.action-bar :global(.ab-until-6) {
			display: none;
		}
	}
	@container action-bar (max-width: 15.999rem) {
		.action-bar :global(.ab-from-7) {
			display: none;
		}
	}
	@container action-bar (min-width: 16rem) {
		.action-bar :global(.ab-until-7) {
			display: none;
		}
	}
	@container action-bar (max-width: 17.999rem) {
		.action-bar :global(.ab-from-8) {
			display: none;
		}
	}
	@container action-bar (min-width: 18rem) {
		.action-bar :global(.ab-until-8) {
			display: none;
		}
	}
	@container action-bar (max-width: 19.999rem) {
		.action-bar :global(.ab-from-9) {
			display: none;
		}
	}
	@container action-bar (min-width: 20rem) {
		.action-bar :global(.ab-until-9) {
			display: none;
		}
	}
	@container action-bar (max-width: 21.999rem) {
		.action-bar :global(.ab-from-10) {
			display: none;
		}
	}
	@container action-bar (min-width: 22rem) {
		.action-bar :global(.ab-until-10) {
			display: none;
		}
	}
	@container action-bar (max-width: 23.999rem) {
		.action-bar :global(.ab-from-11) {
			display: none;
		}
	}
	@container action-bar (min-width: 24rem) {
		.action-bar :global(.ab-until-11) {
			display: none;
		}
	}
	@container action-bar (max-width: 25.999rem) {
		.action-bar :global(.ab-from-12) {
			display: none;
		}
	}
	@container action-bar (min-width: 26rem) {
		.action-bar :global(.ab-until-12) {
			display: none;
		}
	}
	@container action-bar (max-width: 27.999rem) {
		.action-bar :global(.ab-from-13) {
			display: none;
		}
	}
	@container action-bar (min-width: 28rem) {
		.action-bar :global(.ab-until-13) {
			display: none;
		}
	}
	@container action-bar (max-width: 29.999rem) {
		.action-bar :global(.ab-from-14) {
			display: none;
		}
	}
	@container action-bar (min-width: 30rem) {
		.action-bar :global(.ab-until-14) {
			display: none;
		}
	}
	@container action-bar (max-width: 31.999rem) {
		.action-bar :global(.ab-from-15) {
			display: none;
		}
	}
	@container action-bar (min-width: 32rem) {
		.action-bar :global(.ab-until-15) {
			display: none;
		}
	}
	@container action-bar (max-width: 33.999rem) {
		.action-bar :global(.ab-from-16) {
			display: none;
		}
	}
	@container action-bar (min-width: 34rem) {
		.action-bar :global(.ab-until-16) {
			display: none;
		}
	}
	@container action-bar (max-width: 35.999rem) {
		.action-bar :global(.ab-from-17) {
			display: none;
		}
	}
	@container action-bar (min-width: 36rem) {
		.action-bar :global(.ab-until-17) {
			display: none;
		}
	}
	@container action-bar (max-width: 37.999rem) {
		.action-bar :global(.ab-from-18) {
			display: none;
		}
	}
	@container action-bar (min-width: 38rem) {
		.action-bar :global(.ab-until-18) {
			display: none;
		}
	}
	@container action-bar (max-width: 39.999rem) {
		.action-bar :global(.ab-from-19) {
			display: none;
		}
	}
	@container action-bar (min-width: 40rem) {
		.action-bar :global(.ab-until-19) {
			display: none;
		}
	}
	@container action-bar (max-width: 43.999rem) {
		.action-bar :global(.ab-from-20) {
			display: none;
		}
	}
	@container action-bar (min-width: 44rem) {
		.action-bar :global(.ab-until-20) {
			display: none;
		}
	}
	@container action-bar (max-width: 47.999rem) {
		.action-bar :global(.ab-from-21) {
			display: none;
		}
	}
	@container action-bar (min-width: 48rem) {
		.action-bar :global(.ab-until-21) {
			display: none;
		}
	}
	@container action-bar (max-width: 55.999rem) {
		.action-bar :global(.ab-from-22) {
			display: none;
		}
	}
	@container action-bar (min-width: 56rem) {
		.action-bar :global(.ab-until-22) {
			display: none;
		}
	}
	@container action-bar (max-width: 63.999rem) {
		.action-bar :global(.ab-from-23) {
			display: none;
		}
	}
	@container action-bar (min-width: 64rem) {
		.action-bar :global(.ab-until-23) {
			display: none;
		}
	}
	@container action-bar (max-width: 71.999rem) {
		.action-bar :global(.ab-from-24) {
			display: none;
		}
	}
	@container action-bar (min-width: 72rem) {
		.action-bar :global(.ab-until-24) {
			display: none;
		}
	}
	@container action-bar (max-width: 79.999rem) {
		.action-bar :global(.ab-from-25) {
			display: none;
		}
	}
	@container action-bar (min-width: 80rem) {
		.action-bar :global(.ab-until-25) {
			display: none;
		}
	}
</style>
