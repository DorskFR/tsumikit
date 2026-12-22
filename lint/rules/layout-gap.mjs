import { walkMarkup } from '../context.mjs';
import { NAMED_SPACING, nearestToken } from '../tokens.mjs';
import { composition } from './composition.mjs';

const LAYOUTS = new Set(['Stack', 'Cluster', 'AutoGrid', 'Card', 'MasterDetail']);
const KEYWORDS = new Set(['normal', 'inherit', 'initial', 'unset', 'revert', 'revert-layer']);

/** The valid replacement of one invalid gap part, or null when the part is valid. @param {string} part */
export function gapFix(part) {
	if (KEYWORDS.has(part.toLowerCase())) return null;
	const n = /^\d*\.?\d+$/.test(part) ? Number(part) : null;
	if (n === 0) return null;
	if (n !== null) return `var(${nearestToken(`--sp-${String(n > 12 ? n / 4 : n).replace('.', '-')}`)})`;
	const named = NAMED_SPACING[part.toLowerCase()];
	if (named) return named === '--sp-0' ? '0' : `var(${named})`;
	const token = /^(?:--)?((?:sp|space|spacing|gap)-[\w-]+)$/.exec(part);
	if (token) return `var(${nearestToken(`--${token[1]}`)})`;
	return /^[a-z][\w-]*$/i.test(part) ? 'var(--sp-3)' : null;
}

/** String or number results an attribute expression can take. @param {any} node @returns {{ value: string, start: number }[]} */
function literals(node) {
	if (node?.type === 'Literal' && (typeof node.value === 'string' || typeof node.value === 'number')) return [{ value: String(node.value), start: node.start }];
	if (node?.type === 'ConditionalExpression') return [...literals(node.consequent), ...literals(node.alternate)];
	if (node?.type === 'LogicalExpression') return [...literals(node.left), ...literals(node.right)];
	return [];
}

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'layout-gap',
	description: 'unitless or named gap on Stack/Cluster/AutoGrid/Card/MasterDetail (invalid CSS, so no gap)',
	check(ctx) {
		walkMarkup(ctx, (/** @type {any} */ node) => {
			if (node.type !== 'Component' && node.type !== 'SvelteComponent') return;
			const name = composition(ctx).kitName(node);
			if (!name || !LAYOUTS.has(name)) return;
			const attr = node.attributes.find((/** @type {any} */ a) => a.type === 'Attribute' && a.name === 'gap');
			if (!attr || attr.value === true) return;
			const parts = Array.isArray(attr.value) ? attr.value : [attr.value];
			const values = parts.length !== 1 ? [] : parts[0].type === 'Text' ? [{ value: parts[0].data, start: attr.start }] : literals(parts[0].expression);
			for (const { value, start } of values) {
				/** @type {string[]} */
				const tokens = value.trim().split(/\s+(?![^(]*\))/);
				const fixed = tokens.map((t) => gapFix(t) ?? t);
				if (tokens.every((t, i) => t === fixed[i])) continue;
				ctx.report('layout-gap', start, `gap="${value}" on ${name} is not a CSS length, so there is no gap; use gap="${fixed.join(' ')}"`);
			}
		});
	}
});
