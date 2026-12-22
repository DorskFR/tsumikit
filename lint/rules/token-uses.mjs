import { walkDeclarations } from '../context.mjs';
import { stripComments } from '../tokens.mjs';

/** @typedef {{ name: string, fallback: boolean, start: number, end: number, line: number }} TokenUse */

const PROSE = /(?:\b[a-z]+\s+){4}/i;
const USE = /var\(\s*(--[\w-]+)\s*([,)]?)/g;

/** @type {WeakMap<import('../context.mjs').Context, TokenUse[]>} */
const cache = new WeakMap();

/**
 * Every `var(--name)` that reaches CSS: style declarations, attribute and prop values, and string literals in
 * scripts and expressions. A name continued by an interpolation (`var(--fs-${size})`) is skipped. `line` is the
 * offset a finding is reported at. Strings that read as sentences are text about CSS, not CSS.
 * @param {import('../context.mjs').Context} ctx
 * @returns {TokenUse[]}
 */
export function tokenUses(ctx) {
	const known = cache.get(ctx);
	if (known) return known;
	/** @type {TokenUse[]} */
	const uses = [];
	/** @param {{ start: number, end: number }} node @param {number} [line] */
	const scan = (node, line) => {
		for (const m of stripComments(ctx.text(node)).matchAll(USE)) {
			if (!m[2]) continue;
			const start = node.start + m.index;
			uses.push({ name: m[1], fallback: m[2] === ',', start, end: start + m[0].length, line: line ?? start });
		}
	};
	walkDeclarations(ctx, (d) => scan(d, d.start));

	/** @param {any} node @param {boolean} attribute */
	const visit = (node, attribute) => {
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node)) {
			for (const child of node) visit(child, attribute);
			return;
		}
		if ((node.type === 'Literal' && typeof node.value === 'string') || node.type === 'TemplateElement' || (attribute && node.type === 'Text')) {
			if (!PROSE.test(ctx.text(node).replace(/\([^()]*\)/g, ' '))) scan(node);
			return;
		}
		const inside = attribute || node.type === 'Attribute' || node.type === 'StyleDirective';
		for (const [key, value] of Object.entries(node)) {
			if (key !== 'metadata' && key !== 'loc' && key !== 'parent' && typeof value === 'object') visit(value, inside && key !== 'fragment');
		}
	};
	visit(ctx.fragment, false);
	visit(ctx.module?.content, false);
	visit(ctx.instance?.content, false);
	cache.set(ctx, uses);
	return uses;
}
