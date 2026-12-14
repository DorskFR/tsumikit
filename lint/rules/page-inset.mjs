import { classAttribute, declarationsFor, shellRegions, staticClasses } from './composition.mjs';

const HORIZONTAL = /^(padding|margin)-(inline(-start|-end)?|left|right)$/;
const NOT_INSET = /^(0(\.0+)?[a-z%]*|auto|inherit|initial|unset|revert(-layer)?|!important)$/i;
const UTILITY = /^(?:[\w-]+:)*!?(?:p|px|ps|pe|pl|pr|m|mx|ms|me|ml|mr)-(?!0$|auto$)\S+$/;

/** @param {string} value */
function topLevelTokens(value) {
	/** @type {string[]} */
	const tokens = [];
	let depth = 0;
	let current = '';
	for (const ch of value.trim()) {
		if (ch === '(') depth++;
		if (ch === ')') depth--;
		if (/\s/.test(ch) && depth === 0) {
			if (current) tokens.push(current);
			current = '';
		} else current += ch;
	}
	if (current) tokens.push(current);
	return tokens.filter((t) => t.toLowerCase() !== '!important');
}

/** @param {string} property @param {string} value */
export function horizontalInsets(property, value) {
	const tokens = topLevelTokens(value);
	/** @type {string[]} */
	let horizontal = [];
	if (property === 'padding' || property === 'margin') {
		horizontal = tokens.length === 1 ? tokens : tokens.length === 4 ? [tokens[1], tokens[3]] : tokens.slice(1, 2);
	} else if (HORIZONTAL.test(property)) horizontal = tokens;
	return horizontal.filter((t) => !NOT_INSET.test(t) && !t.startsWith('-') && !/^calc\(\s*-/.test(t));
}

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'page-inset',
	description: 'horizontal padding/margin or gutter utilities on page sections inside a managed shell',
	check(ctx) {
		/** @type {Set<number>} */
		const reported = new Set();
		/** @param {number} offset @param {string} message */
		const report = (offset, message) => {
			if (reported.has(offset)) return;
			reported.add(offset);
			ctx.report('page-inset', offset, message);
		};
		for (const { shellName, nodes } of shellRegions(ctx)) {
			const owns = `${shellName} owns the page gutter`;
			for (const governed of nodes) {
				if (!governed.pageLevel) continue;
				const { node } = governed;
				for (const d of declarationsFor(ctx, governed)) {
					if (!horizontalInsets(d.property, d.value).length) continue;
					report(d.start, `${d.property}: ${d.value} on a page section inside ${shellName} adds a second inset; drop it, ${owns} (vertical spacing is fine)`);
				}
				if (node.type !== 'RegularElement' && node.type !== 'Component') continue;
				const utilities = [...staticClasses(node)].filter((c) => UTILITY.test(c) || c === 'container');
				if (utilities.length) {
					report(classAttribute(node)?.start ?? node.start, `class ${utilities.join(' ')} on a page section inside ${shellName} adds a second inset; drop it, ${owns}`);
				}
			}
		}
	}
});
