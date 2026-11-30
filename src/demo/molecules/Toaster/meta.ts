import type { ComponentMeta } from '../../framework/registry';

export const meta: ComponentMeta = {
	description:
		'Bottom-centred toast stack fed by the toasts store: five tones, timed or sticky, an optional async action with a close button beside it, undo with optimistic apply, a one-row status toast updated in place (reconnecting, offline, syncing) that can pin to the top, pause on hover, swipe sideways on touch to dismiss, moves into an open modal.',
	keywords: [
		'toast',
		'notification',
		'snackbar',
		'undo',
		'optimistic',
		'status',
		'live region',
		'store',
		'swipe',
		'reconnecting',
		'offline',
		'banner',
	],
	seeAlso: ['Callout', 'Modal', 'StatusBar'],
};
