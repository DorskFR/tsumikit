type Text = string | (() => string);
type Named = (name: string) => string;
type Numbered = (n: number) => string;

/**
 * Every built-in string the kit renders without a prop. A value is a string or a function
 * returning one, re-read on each render, so message functions (Paraglide's `m.close`) follow
 * the locale. The parameterized ones (`page`, `slide`, ...) take the value to insert.
 */
export interface KitLabels {
	actions: Text;
	all: Text;
	allCaughtUp: Text;
	attach: Text;
	auto: Text;
	back: Text;
	branch: Text;
	cancel: Text;
	carousel: Text;
	chooseEmoji: Text;
	chooseFile: Text;
	chooseSlide: Text;
	clear: Text;
	close: Text;
	closeDialog: Text;
	closeNamed: Named;
	closeNotifications: Text;
	closePanel: Text;
	closeTab: Text;
	code: Text;
	confirm: Text;
	copied: Text;
	copy: Text;
	copyFailed: Text;
	dark: Text;
	date: Text;
	/** Language tag of written-out dates; empty follows `<html lang>`, then English. */
	dateLocale: Text;
	dateTime: Text;
	details: Text;
	dismiss: Text;
	dismissNamed: Named;
	displayMode: Text;
	done: Text;
	dropFiles: Text;
	error: Text;
	experimental: Text;
	failedToLoad: Text;
	fields: Text;
	filterNotifications: Text;
	followSystem: Text;
	invalidValue: Text;
	jumpToLatest: Text;
	largerText: Text;
	light: Text;
	list: Text;
	loading: Text;
	loadingNotifications: Text;
	loadingStatus: Text;
	loadMore: Text;
	loadOlder: Text;
	localTime: Text;
	look: Text;
	mainNavigation: Text;
	markAllRead: Text;
	messagePlaceholder: Text;
	messages: Text;
	more: Text;
	moreActions: Text;
	motion: Text;
	motionReducedMotionHint: Text;
	mute: Text;
	muted: Text;
	needsAction: Text;
	nextPage: Text;
	nextSlide: Text;
	noCap: Text;
	noData: Text;
	noEmojiMatches: Text;
	noMoreItems: Text;
	noNotifications: Text;
	notifications: Text;
	open: Text;
	operators: Text;
	options: Text;
	page: Numbered;
	pagination: Text;
	preview: Text;
	previousPage: Text;
	previousSlide: Text;
	primary: Text;
	pullRequest: Text;
	pullToRefresh: Text;
	refreshing: Text;
	relative: Text;
	releaseToRefresh: Text;
	remove: Text;
	reset: Text;
	resize: Text;
	resizeDialog: Text;
	resizeNamed: Named;
	resizeSidebar: Text;
	retry: Text;
	search: Text;
	searchEmoji: Text;
	seek: Text;
	select: Text;
	selectAll: Text;
	scrollArea: Text;
	selected: Numbered;
	selection: Text;
	selectPlaceholder: Text;
	send: Text;
	showLess: Text;
	showMore: Text;
	sidePanel: Text;
	slide: Numbered;
	smallerText: Text;
	sound: Text;
	soundEffects: Text;
	soundOffHint: Text;
	soundReducedMotionHint: Text;
	startRotation: Text;
	stopRotation: Text;
	table: Text;
	tabs: Text;
	textSize: Text;
	textSizeValue: Named;
	theme: Text;
	themeNamed: Named;
	thinking: Text;
	time: Text;
	/** Wraps a past duration: `3m` reads `3m ago`. */
	timeAgo: Named;
	timeDays: Numbered;
	timeHours: Numbered;
	/** Wraps a future duration: `3m` reads `in 3m`. */
	timeIn: Named;
	timeMinutes: Numbered;
	timeMonths: Numbered;
	timeSeconds: Numbered;
	timeYears: Numbered;
	timeZone: Text;
	today: Text;
	toggleNavigation: Text;
	toggleRemainingTime: Text;
	unixTime: Text;
	unmute: Text;
	unread: Text;
	values: Text;
	volume: Text;
	working: Text;
	yesterday: Text;
}

export const DEFAULT_LABELS: Readonly<KitLabels> = Object.freeze({
	actions: 'Actions',
	all: 'All',
	allCaughtUp: 'You are all caught up.',
	attach: 'Attach',
	auto: 'Auto',
	back: 'Back',
	branch: 'Branch',
	cancel: 'Cancel',
	carousel: 'Carousel',
	chooseEmoji: 'Choose an emoji',
	chooseFile: 'Choose file',
	chooseSlide: 'Choose slide',
	clear: 'Clear',
	close: 'Close',
	closeDialog: 'Close dialog',
	closeNamed: (name: string) => `Close ${name}`,
	closeNotifications: 'Close notifications',
	closePanel: 'Close panel',
	closeTab: 'Close tab',
	code: 'Code',
	confirm: 'Confirm',
	copied: 'Copied',
	copy: 'Copy',
	copyFailed: 'Copy failed',
	dark: 'Dark',
	date: 'Date',
	dateLocale: '',
	dateTime: 'Date+time',
	details: 'Details',
	dismiss: 'Dismiss',
	dismissNamed: (name: string) => `Dismiss: ${name}`,
	displayMode: 'Display mode',
	done: 'Done',
	dropFiles: 'Drop files here',
	error: 'Error',
	experimental: 'beta',
	failedToLoad: 'Failed to load',
	fields: 'Fields',
	filterNotifications: 'Filter notifications',
	followSystem: 'Follow the system light/dark setting',
	invalidValue: 'Invalid value',
	jumpToLatest: 'Jump to latest',
	largerText: 'Larger text',
	light: 'Light',
	list: 'List',
	loading: 'Loading',
	loadingNotifications: 'Loading notifications',
	loadingStatus: 'Loading…',
	loadMore: 'Load more',
	loadOlder: 'Load older',
	localTime: 'Local',
	look: 'Look',
	mainNavigation: 'Main navigation',
	markAllRead: 'Mark all read',
	messagePlaceholder: 'Message…',
	messages: 'Messages',
	more: 'More',
	moreActions: 'More actions',
	motion: 'Motion',
	motionReducedMotionHint:
		'Your system asks for reduced motion: effects show their static fallback.',
	mute: 'Mute',
	muted: 'Muted',
	needsAction: 'Needs action',
	nextPage: 'Next page',
	nextSlide: 'Next slide',
	noCap: 'no cap',
	noData: 'No data.',
	noEmojiMatches: 'No emoji matches.',
	noMoreItems: 'No more items',
	noNotifications: 'No notifications',
	notifications: 'Notifications',
	open: 'Open',
	operators: 'Operators',
	options: 'Options',
	page: (n: number) => `Page ${n}`,
	pagination: 'Pagination',
	preview: 'Preview',
	previousPage: 'Previous page',
	previousSlide: 'Previous slide',
	primary: 'Primary',
	pullRequest: 'Pull request',
	pullToRefresh: 'Pull to refresh',
	refreshing: 'Refreshing…',
	relative: 'Relative',
	releaseToRefresh: 'Release to refresh',
	remove: 'Remove',
	reset: 'Reset',
	resize: 'Resize',
	resizeDialog: 'Resize dialog width',
	resizeNamed: (name: string) => `Resize ${name}`,
	resizeSidebar: 'Resize sidebar',
	retry: 'Retry',
	search: 'Search',
	searchEmoji: 'Search an emoji…',
	seek: 'Seek',
	select: 'Select',
	selectAll: 'Select all',
	scrollArea: 'Scrollable content',
	selected: (n: number) => `${n} selected`,
	selection: 'Selection',
	selectPlaceholder: 'Select…',
	send: 'Send',
	showLess: 'Show less',
	showMore: 'Show more',
	sidePanel: 'Side panel',
	slide: (n: number) => `Slide ${n}`,
	smallerText: 'Smaller text',
	sound: 'Sound',
	soundEffects: 'Sound effects',
	soundOffHint: 'Off. Nothing is loaded until you turn it on.',
	soundReducedMotionHint:
		'Decorative sounds are muted because your system asks for reduced motion.',
	startRotation: 'Start automatic rotation',
	stopRotation: 'Stop automatic rotation',
	table: 'Table',
	tabs: 'Tabs',
	textSize: 'Text size',
	textSizeValue: (level: string) => `Text size: ${level}`,
	theme: 'Theme',
	themeNamed: (name: string) => `Theme: ${name}`,
	thinking: 'Thinking',
	time: 'Time',
	timeAgo: (duration: string) => `${duration} ago`,
	timeDays: (n: number) => `${n}d`,
	timeHours: (n: number) => `${n}h`,
	timeIn: (duration: string) => `in ${duration}`,
	timeMinutes: (n: number) => `${n}m`,
	timeMonths: (n: number) => `${n}mo`,
	timeSeconds: (n: number) => `${n}s`,
	timeYears: (n: number) => `${n}y`,
	timeZone: 'Time zone',
	today: 'Today',
	toggleNavigation: 'Toggle navigation',
	toggleRemainingTime: 'Toggle remaining time',
	unixTime: 'Unix',
	unmute: 'Unmute',
	unread: 'Unread',
	values: 'Values',
	volume: 'Volume',
	working: 'Working',
	yesterday: 'Yesterday',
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
