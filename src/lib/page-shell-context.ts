import { getContext, setContext } from 'svelte';

const PAGE_SHELL_KEY = Symbol('tsu-page-shell');

export function setPageShell(): void {
	setContext(PAGE_SHELL_KEY, true);
}

export function inPageShell(): boolean {
	return getContext<boolean | undefined>(PAGE_SHELL_KEY) === true;
}
