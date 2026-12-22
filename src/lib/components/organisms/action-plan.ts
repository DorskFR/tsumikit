import type { IconName } from '../atoms/Icon.svelte';

export interface PageAction {
	/** Stable identity; unique per `target` within one region. */
	id: string;
	/** What the action acts on (a track, an episode). Same `id` on different targets is allowed. */
	target?: string;
	label: string;
	/** With an icon a secondary renders icon-only inline (label as its accessible name); without, as a text button. */
	icon?: IconName;
	disabled?: boolean;
	danger?: boolean;
	onselect?: () => void;
	href?: string;
}

export const ACTION_TIERS = [
	0, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 44, 48, 56, 64, 72,
	80,
] as const;

const GAP = 0.5;
const ICON_BOX = 2.75;
const TEXT_PAD = 2 * 1 + 2 * 0.0625;
const ICON_LEAD = 1 + 0.5;
const LABEL_EM = 0.8125;
const SAFETY = 1.1;

const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;

export function labelWidth(label: string): number {
	let em = 0;
	for (const ch of label) em += WIDE.test(ch) ? 1 : 0.6;
	return em * LABEL_EM * SAFETY;
}

export function primaryCost(action: PageAction): number {
	return TEXT_PAD + (action.icon ? ICON_LEAD : 0) + labelWidth(action.label);
}

export function secondaryCost(action: PageAction): number {
	return action.icon ? ICON_BOX : TEXT_PAD + labelWidth(action.label);
}

export interface ActionPlan {
	/** Per secondary: index into ACTION_TIERS from which it shows inline (`ACTION_TIERS.length` = never). */
	inlineFrom: number[];
	/** Index into ACTION_TIERS from which the More menu is not needed (`ACTION_TIERS.length` = always needed). */
	moreUntil: number;
}

function inlineCount(width: number, base: number, costs: number[], max: number): number {
	let best = 0;
	let used = base;
	for (let k = 1; k <= Math.min(costs.length, max); k++) {
		used += GAP + costs[k - 1];
		const more = k < costs.length ? GAP + ICON_BOX : 0;
		if (used + more <= width) best = k;
	}
	return best;
}

/**
 * Which secondaries sit inline at each tier. Order is priority: the inline set
 * is always a prefix, and every secondary is either inline or in More, never both.
 */
export function planActions(
	primary: PageAction | undefined,
	secondary: readonly PageAction[],
	{ maxInline = 4 }: { maxInline?: number } = {},
): ActionPlan {
	const base = primary ? primaryCost(primary) : -GAP;
	const costs = secondary.map(secondaryCost);
	const counts = ACTION_TIERS.map((w, t) => (t === 0 ? 0 : inlineCount(w, base, costs, maxInline)));
	for (let t = 1; t < counts.length; t++) counts[t] = Math.max(counts[t], counts[t - 1]);
	const first = (pred: (k: number) => boolean) => {
		const t = counts.findIndex(pred);
		return t < 0 ? ACTION_TIERS.length : t;
	};
	return {
		inlineFrom: secondary.map((_, i) => first((k) => k > i)),
		moreUntil: secondary.length ? first((k) => k >= secondary.length) : 0,
	};
}

export function inlineAt(plan: ActionPlan, widthRem: number): number {
	let tier = 0;
	for (let t = 0; t < ACTION_TIERS.length; t++) if (ACTION_TIERS[t] <= widthRem) tier = t;
	return plan.inlineFrom.filter((from) => from <= tier).length;
}

/** Width (rem) from which a bar shows everything it ever shows inline: its natural width. */
export function naturalWidth(
	primary: PageAction | undefined,
	secondary: readonly PageAction[],
	plan: ActionPlan,
): number {
	const tiers = [...plan.inlineFrom, plan.moreUntil].filter((t) => t < ACTION_TIERS.length);
	const more = secondary.length ? ICON_BOX + (primary ? GAP : 0) : 0;
	return Math.max(
		(primary ? primaryCost(primary) : 0) + more,
		...tiers.map((t) => ACTION_TIERS[t]),
	);
}

export type ActionRef = Pick<PageAction, 'id' | 'target'>;

export function duplicateActions(actions: readonly (ActionRef | undefined)[]): string[] {
	const seen = new Set<string>();
	const dupes = new Set<string>();
	for (const a of actions) {
		if (!a) continue;
		const key = `${a.id}@${a.target ?? ''}`;
		if (seen.has(key)) dupes.add(key);
		seen.add(key);
	}
	return [...dupes];
}

/** Throws in dev, logs otherwise, when one region declares the same (id, target) twice. */
export function checkActions(
	actions: readonly (ActionRef | undefined)[],
	region: string,
	dev: boolean,
): void {
	const dupes = duplicateActions(actions);
	if (!dupes.length) return;
	const message = `${region}: duplicate action (id@target) ${dupes.join(', ')}`;
	if (dev) throw new Error(message);
	console.error(message);
}
