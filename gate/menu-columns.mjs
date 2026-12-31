import { elements, querySelectorAll, textContent } from './html.mjs';

const TICK = 'M20 6 9 17l-5-5';

/** @typedef {import('./html.mjs').Element} Element */

/** @param {Element} el @param {(e: Element) => boolean} test */
const holds = (el, test) => test(el) || [...elements(el)].some(test);
/** @param {Element} el */
const isTick = (el) => holds(el, (e) => e.tag === 'path' && e.attrs.get('d') === TICK);
/** @param {Element} el */
const isIcon = (el) => !isTick(el) && holds(el, (e) => e.tag === 'svg' || e.tag === 'img');

/**
 * One menu has one column for icons, leading, and one for ticks, trailing. Where any row has an icon, a row without
 * one starts with an empty cell. Rows with a layout of their own (a label made of elements) only answer for their tick.
 * @param {Element} tree
 * @returns {string[]}
 */
export function menuColumns(tree) {
	const problems = [];
	for (const menu of querySelectorAll(tree, '[role="menu"]:not(.radial-menu)')) {
		const rows = querySelectorAll(menu, '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]').flatMap((row) => {
			const cells = /** @type {Element[]} */ (row.children.filter((c) => 'tag' in c));
			const at = cells.findIndex((c) => textContent(c).trim());
			if (at < 0) return [];
			return [{ name: `"${textContent(cells[at]).trim()}"`, leading: cells.slice(0, at), plain: !cells[at].children.some((c) => 'tag' in c) }];
		});
		const label = menu.attrs.get('aria-label') ?? menu.attrs.get('id') ?? 'unnamed';
		const ticks = rows.filter((r) => r.leading.some(isTick)).map((r) => r.name);
		const bare = !rows.some((r) => r.leading.some(isIcon)) ? [] : rows.filter((r) => r.plain && !r.leading.length).map((r) => r.name);
		if (ticks.length) problems.push(`menu "${label}": the tick of ${ticks.join(', ')} stands before its label; a tick stands at the trailing edge`);
		if (bare.length) problems.push(`menu "${label}": ${bare.join(', ')} has no icon column; a row without an icon keeps it empty`);
	}
	return problems;
}
