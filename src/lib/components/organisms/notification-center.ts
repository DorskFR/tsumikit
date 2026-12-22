import type { IconName } from '#lib/components/atoms/Icon.svelte';
import { kitLabel } from '#lib/labels.svelte.js';

export type NotificationFilter = 'all' | 'unread' | 'action';

/** An icon button in the panel header, e.g. a clear-all trash action. */
export type NotificationHeaderAction = {
	icon: IconName;
	/** Accessible name and tooltip. */
	label: string;
	onclick: () => unknown;
	disabled?: boolean;
};

function dateLocale(): string {
	const page = typeof document === 'undefined' ? '' : document.documentElement.lang;
	for (const tag of [kitLabel('dateLocale'), page]) {
		try {
			if (tag) return Intl.getCanonicalLocales(tag)[0];
		} catch {
			// A malformed tag (`fr_FR`) would make every date throw.
		}
	}
	return 'en';
}

/** Day bucket label: "Today", "Yesterday", else a weekday date (with the year when it differs). The words are the
 *  `today` / `yesterday` labels, the date follows the `dateLocale` label, then `<html lang>`, then English. */
export function dayLabel(time: Date | number | string, now: Date = new Date()): string {
	const d = new Date(time);
	const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
	const days = Math.round((start(now) - start(d)) / 86_400_000);
	if (days === 0) return kitLabel('today');
	if (days === 1) return kitLabel('yesterday');
	return d.toLocaleDateString(dateLocale(), {
		weekday: 'long',
		month: 'short',
		day: 'numeric',
		year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
	});
}
