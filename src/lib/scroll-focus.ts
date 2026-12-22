import type { Attachment } from 'svelte/attachments';

const SCROLLS = /auto|scroll/;

function scrolls(node: HTMLElement): boolean {
	const x = node.scrollWidth - node.clientWidth > 1;
	const y = node.scrollHeight - node.clientHeight > 1;
	if (!x && !y) return false;
	const style = getComputedStyle(node);
	return (x && SCROLLS.test(style.overflowX)) || (y && SCROLLS.test(style.overflowY));
}

function watch(node: HTMLElement, label: () => string): () => void {
	const added = new Set<string>();
	const add = (name: string, value: string) => {
		if (node.hasAttribute(name) && !added.has(name)) return;
		added.add(name);
		node.setAttribute(name, value);
	};
	const clear = () => {
		for (const name of added) node.removeAttribute(name);
		added.clear();
	};
	const sync = () => {
		if (!scrolls(node)) return clear();
		add('tabindex', '0');
		// A role on a <table> would replace its table semantics.
		if (node.tagName !== 'TABLE') add('role', 'group');
		if (!node.hasAttribute('aria-labelledby')) add('aria-label', label());
	};
	const resize = new ResizeObserver(sync);
	const observe = () => {
		resize.disconnect();
		resize.observe(node);
		for (const child of node.children) resize.observe(child);
	};
	const mutate = new MutationObserver(observe);
	observe();
	mutate.observe(node, { childList: true });
	return () => {
		resize.disconnect();
		mutate.disconnect();
		clear();
	};
}

/**
 * Makes a scroll container a labelled tab stop while its content overflows, so
 * the keyboard can scroll it: only Chromium and Firefox focus scrollers by
 * themselves. Attributes the author set are kept.
 */
export function scrollFocus(label: () => string): Attachment<HTMLElement> {
	return (node) => {
		if (typeof ResizeObserver === 'undefined') return;
		return watch(node, label);
	};
}

/** `scrollFocus` for scrollers inside rendered HTML, matched by `selector` as the content changes. */
export function scrollFocusWithin(
	selector: string,
	label: (node: HTMLElement) => string,
): Attachment<HTMLElement> {
	return (root) => {
		if (typeof ResizeObserver === 'undefined') return;
		const watched = new Map<HTMLElement, () => void>();
		const scan = () => {
			for (const [node, stop] of watched) {
				if (root.contains(node)) continue;
				stop();
				watched.delete(node);
			}
			for (const node of root.querySelectorAll<HTMLElement>(selector)) {
				if (!watched.has(node))
					watched.set(
						node,
						watch(node, () => label(node)),
					);
			}
		};
		scan();
		const observer = new MutationObserver(scan);
		observer.observe(root, { childList: true, subtree: true });
		return () => {
			observer.disconnect();
			for (const stop of watched.values()) stop();
		};
	};
}
