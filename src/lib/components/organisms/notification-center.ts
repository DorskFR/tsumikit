import type { IconName } from '#lib/components/atoms/Icon.svelte';

export type NotificationFilter = 'all' | 'unread' | 'action';

/** An icon button in the panel header, e.g. a clear-all trash action. */
export type NotificationHeaderAction = {
	icon: IconName;
	/** Accessible name and tooltip. */
	label: string;
	onclick: () => unknown;
	disabled?: boolean;
};

/** Day bucket label: "Today", "Yesterday", else a weekday date (with the year when it differs). */
export function dayLabel(time: Date | number | string, now: Date = new Date()): string {
	const d = new Date(time);
	const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
	const days = Math.round((start(now) - start(d)) / 86_400_000);
	if (days === 0) return 'Today';
	if (days === 1) return 'Yesterday';
	return d.toLocaleDateString(undefined, {
		weekday: 'long',
		month: 'short',
		day: 'numeric',
		year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
	});
}
