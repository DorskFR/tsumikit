import { getContext, setContext } from 'svelte';
import type { ControlSize } from '#lib/size.js';

export const BUTTON_GROUP_KEY = Symbol('tsu-button-group');

/** Defaults for the segments; a segment's own prop still wins. */
export type ButtonGroupContext = {
	readonly size: ControlSize | undefined;
	readonly control: boolean;
	readonly collapseLabel: 'never' | 'always' | 'mobile' | 'container';
};

export function setButtonGroupContext(ctx: ButtonGroupContext): ButtonGroupContext {
	return setContext(BUTTON_GROUP_KEY, ctx);
}

export function getButtonGroupContext(): ButtonGroupContext | undefined {
	return getContext<ButtonGroupContext | undefined>(BUTTON_GROUP_KEY);
}
