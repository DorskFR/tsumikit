import type { Attachment } from 'svelte/attachments';

/**
 * Shows an ellipsis-cut label's full text as its `title` while it is cut.
 * An author-set `title` is left alone.
 */
export const cutTitle: Attachment<HTMLElement> = (node) => {
	if (node.hasAttribute('title') || typeof ResizeObserver === 'undefined') return;
	const check = () => {
		if (node.scrollWidth - node.clientWidth > 1) node.title = node.textContent?.trim() ?? '';
		else node.removeAttribute('title');
	};
	const ro = new ResizeObserver(check);
	ro.observe(node);
	check();
	return () => {
		ro.disconnect();
		node.removeAttribute('title');
	};
};
