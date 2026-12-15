type Text = string | (() => string);
type Named = (name: string) => string;
type Numbered = (n: number) => string;

/**
 * Every built-in string the kit renders without a prop. A value is a string or a function
 * returning one, re-read on each render, so message functions (Paraglide's `m.close`) follow
 * the locale. The parameterized ones (`page`, `slide`, ...) take the value to insert.
 */
export interface KitLabels {
	branch: Text;
	chooseSlide: Text;
	clear: Text;
	closeDialog: Text;
	closeNamed: Named;
	date: Text;
	dateTime: Text;
	dismiss: Text;
	dismissNamed: Named;
	displayMode: Text;
	error: Text;
	filterNotifications: Text;
	invalidValue: Text;
	largerText: Text;
	loadingNotifications: Text;
	localTime: Text;
	nextPage: Text;
	nextSlide: Text;
	page: Numbered;
	previousPage: Text;
	previousSlide: Text;
	pullRequest: Text;
	relative: Text;
	remove: Text;
	resize: Text;
	resizeDialog: Text;
	resizeNamed: Named;
	resizeSidebar: Text;
	search: Text;
	slide: Numbered;
	smallerText: Text;
	startRotation: Text;
	stopRotation: Text;
	textSize: Text;
	textSizeValue: Named;
	time: Text;
	timeZone: Text;
	toggleNavigation: Text;
	unixTime: Text;
	working: Text;
}

export const DEFAULT_LABELS: Readonly<KitLabels> = Object.freeze({
	branch: 'Branch',
	chooseSlide: 'Choose slide',
	clear: 'Clear',
	closeDialog: 'Close dialog',
	closeNamed: (name: string) => `Close ${name}`,
	date: 'Date',
	dateTime: 'Date+time',
	dismiss: 'Dismiss',
	dismissNamed: (name: string) => `Dismiss: ${name}`,
	displayMode: 'Display mode',
	error: 'Error',
	filterNotifications: 'Filter notifications',
	invalidValue: 'Invalid value',
	largerText: 'Larger text',
	loadingNotifications: 'Loading notifications',
	localTime: 'Local',
	nextPage: 'Next page',
	nextSlide: 'Next slide',
	page: (n: number) => `Page ${n}`,
	previousPage: 'Previous page',
	previousSlide: 'Previous slide',
	pullRequest: 'Pull request',
	relative: 'Relative',
	remove: 'Remove',
	resize: 'Resize',
	resizeDialog: 'Resize dialog width',
	resizeNamed: (name: string) => `Resize ${name}`,
	resizeSidebar: 'Resize sidebar',
	search: 'Search',
	slide: (n: number) => `Slide ${n}`,
	smallerText: 'Smaller text',
	startRotation: 'Start automatic rotation',
	stopRotation: 'Stop automatic rotation',
	textSize: 'Text size',
	textSizeValue: (level: string) => `Text size: ${level}`,
	time: 'Time',
	timeZone: 'Time zone',
	toggleNavigation: 'Toggle navigation',
	unixTime: 'Unix',
	working: 'Working',
});

type TextKey = { [K in keyof KitLabels]: KitLabels[K] extends Text ? K : never }[keyof KitLabels];
type ArgKey = Exclude<keyof KitLabels, TextKey>;

let overrides = $state<Partial<KitLabels>>({});

/**
 * Replace the kit's built-in strings, once at app start. Keys left out keep their English
 * default; a later call replaces the earlier one. Values are shared by every render, server
 * side too: pass functions that resolve the locale per call, never strings of one request.
 */
export function setLabels(labels: Partial<KitLabels>): void {
	overrides = { ...labels };
}

export function kitLabel<K extends TextKey>(key: K): string;
export function kitLabel<K extends ArgKey>(key: K, arg: Parameters<KitLabels[K]>[0]): string;
export function kitLabel(key: keyof KitLabels, arg?: unknown): string {
	const value = (overrides[key] ?? DEFAULT_LABELS[key]) as Text | ((a: unknown) => string);
	return typeof value === 'function' ? value(arg) : value;
}
