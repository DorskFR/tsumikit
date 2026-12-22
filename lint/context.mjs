import { parse } from 'svelte/compiler';

/**
 * @typedef {import('svelte/compiler').AST.Fragment} Fragment
 * @typedef {import('svelte/compiler').AST.ElementLike} ElementLike
 * @typedef {import('svelte/compiler').AST.Attribute} Attribute
 * @typedef {import('svelte/compiler').AST.StyleDirective} StyleDirective
 * @typedef {Fragment['nodes'][number]} MarkupNode
 * @typedef {import('svelte/compiler').AST.CSS.Declaration} Declaration
 * @typedef {import('svelte/compiler').AST.CSS.Atrule} Atrule
 * @typedef {import('svelte/compiler').AST.CSS.Rule} CssRule
 * @typedef {{ property: string, value: string, start: number }} DeclarationLike
 * @typedef {{ file: string, line: number, column: number, rule: string, severity: 'error', message: string }} Finding
 * @typedef {ReturnType<typeof createContext>} Context
 * @typedef {{ id: string, description: string, check: (ctx: Context) => void }} LintRule
 */

const IGNORE_RE = /tsumikit-lint-ignore\b([^\n]*?)(?=-->|\*\/|\n|$)/g;

/** Rules that only yield to a per-line ignore naming them with a reason; `--disable` refuses them. */
export const COMPOSITION_RULES = new Set([
	'raw-action-row',
	'duplicate-action-id',
	'page-inset',
	'fixed-content-width'
]);

/** @param {string} source */
function lineStarts(source) {
	const starts = [0];
	for (let i = 0; i < source.length; i++) {
		if (source.charCodeAt(i) === 10) starts.push(i + 1);
	}
	return starts;
}

/** @param {number[]} starts @param {number} offset */
function positionOf(starts, offset) {
	let lo = 0;
	let hi = starts.length - 1;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (starts[mid] <= offset) lo = mid;
		else hi = mid - 1;
	}
	return { line: lo + 1, column: offset - starts[lo] + 1 };
}

/**
 * Collects `tsumikit-lint-ignore [rule ...] [-- reason]` comments. A comment
 * suppresses the named rules (all rules when none is given) on the following
 * line, and on its own line when code precedes it.
 * @param {string} source
 * @param {number[]} starts
 */
function collectIgnores(source, starts) {
	/** @type {Map<number, { all: boolean, rules: Map<string, string> }>} */
	const ignores = new Map();
	/** @param {number} line @param {string[]} rules @param {string} reason */
	const add = (line, rules, reason) => {
		const entry = ignores.get(line) ?? { all: false, rules: new Map() };
		if (!rules.length) entry.all = true;
		for (const rule of rules) entry.rules.set(rule, entry.rules.get(rule) || reason);
		ignores.set(line, entry);
	};
	for (const m of source.matchAll(IGNORE_RE)) {
		const { line } = positionOf(starts, m.index);
		const [head, ...rest] = m[1].split(/\s--(?=\s|$)/);
		const rules = head.split(/[\s,]+/).filter((r) => /^[\w-]+$/.test(r));
		const reason = rest.join(' -- ').trim();
		const lineText = source.slice(starts[line - 1], m.index);
		if (/\S/.test(lineText.replace(/(\/\*|<!--|\/\/)\s*$/, ''))) add(line, rules, reason);
		add(line + 1, rules, reason);
	}
	return ignores;
}

/** @typedef {{ composition?: import('./rules/composition.mjs').Composition, tokens?: { names: Set<string>, prefixes: Set<string> } }} LintOptions */

/**
 * Parses a .svelte or .css source into a lint context. CSS is wrapped in a
 * <style> element so the Svelte CSS parser can be reused; offsets are shifted
 * back when reporting.
 * @param {string} file
 * @param {string} source
 * @param {LintOptions} [options]
 */
export function createContext(file, source, options = {}) {
	const isCss = /\.css$/i.test(file);
	const shift = isCss ? '<style>'.length : 0;
	const parsed = parse(isCss ? `<style>${source}</style>` : source, { modern: true });
	const starts = lineStarts(source);
	const ignores = collectIgnores(source, starts);
	/** @type {Finding[]} */
	const findings = [];
	const parseSource = isCss ? `<style>${source}</style>` : source;

	return {
		file,
		source,
		isCss,
		css: parsed.css,
		fragment: isCss ? null : parsed.fragment,
		instance: isCss ? null : parsed.instance,
		module: isCss ? null : parsed.module,
		options,
		/** @param {{ start: number, end: number }} node */
		text(node) {
			return parseSource.slice(node.start, node.end);
		},
		/** @param {number} offset */
		loc(offset) {
			return positionOf(starts, Math.max(0, offset - shift));
		},
		/** @param {string} rule @param {number} offset @param {string} message */
		report(rule, offset, message) {
			const { line, column } = this.loc(offset);
			const ignored = ignores.get(line);
			let text = message;
			if (COMPOSITION_RULES.has(rule)) {
				if (ignored?.rules.get(rule)) return;
				if (ignored?.rules.has(rule)) text += `; an ignore needs a reason: tsumikit-lint-ignore ${rule} -- <why>`;
				else if (ignored?.all) text += `; a blanket ignore does not cover ${rule}, name it with a reason`;
			} else if (ignored?.all || ignored?.rules.has(rule)) return;
			findings.push({ file, line, column, rule, severity: 'error', message: text });
		},
		findings
	};
}

/**
 * Visits every CSS declaration with its enclosing selectors and at-rules.
 * `cb(declaration, { selectors, atrules })` where `selectors` are the selector
 * texts of enclosing rules (outermost first) and `atrules` the enclosing
 * at-rule nodes.
 * @param {Context} ctx
 * @param {(declaration: Declaration, scope: { selectors: string[], atrules: Atrule[] }) => void} cb
 */
export function walkDeclarations(ctx, cb) {
	if (!ctx.css) return;
	/**
	 * @param {Array<Declaration | CssRule | Atrule>} nodes
	 * @param {string[]} selectors
	 * @param {Atrule[]} atrules
	 */
	const visit = (nodes, selectors, atrules) => {
		for (const node of nodes) {
			if (node.type === 'Declaration') cb(node, { selectors, atrules });
			else if (node.type === 'Rule') {
				visit(node.block.children, [...selectors, ctx.text(node.prelude)], atrules);
			} else if (node.type === 'Atrule' && node.block) {
				visit(node.block.children, selectors, [...atrules, node]);
			}
		}
	};
	visit(ctx.css.children, [], []);
}

/** @param {Context} ctx @param {(node: Atrule) => void} cb */
export function walkAtrules(ctx, cb) {
	if (!ctx.css) return;
	/** @param {Array<Declaration | CssRule | Atrule>} nodes */
	const visit = (nodes) => {
		for (const node of nodes) {
			if (node.type === 'Atrule') {
				cb(node);
				if (node.block) visit(node.block.children);
			} else if (node.type === 'Rule') visit(node.block.children);
		}
	};
	visit(ctx.css.children);
}

const CHILD_KEYS = ['fragment', 'consequent', 'alternate', 'body', 'fallback', 'pending', 'then', 'catch'];

/**
 * Visits every markup node (elements, components, blocks) depth-first.
 * @param {Context} ctx
 * @param {(node: MarkupNode) => void} cb
 */
export function walkMarkup(ctx, cb) {
	if (!ctx.fragment) return;
	/** @param {MarkupNode | Fragment | null | undefined} node */
	const visit = (node) => {
		if (!node || typeof node !== 'object') return;
		if (node.type === 'Fragment') {
			for (const child of node.nodes) visit(child);
			return;
		}
		cb(node);
		const children = /** @type {Partial<Record<string, Fragment | null>>} */ (/** @type {unknown} */ (node));
		for (const key of CHILD_KEYS) {
			if (children[key]) visit(children[key]);
		}
	};
	visit(ctx.fragment);
}

/**
 * Joined text of a static attribute value, or null when any part is dynamic.
 * @param {Attribute['value'] | StyleDirective['value']} value
 */
function staticText(value) {
	if (value === true) return '';
	let out = '';
	for (const v of Array.isArray(value) ? value : [value]) {
		if (v.type !== 'Text') return null;
		out += v.data;
	}
	return out;
}

/**
 * Static text of an attribute, or null when it is dynamic or absent.
 * @param {ElementLike} node
 * @param {string} name
 */
export function staticAttribute(node, name) {
	const attr = node.attributes.find((a) => a.type === 'Attribute' && a.name === name);
	if (!attr || attr.type !== 'Attribute') return null;
	return staticText(attr.value);
}

/** @param {ElementLike} node @param {string} name */
export function hasAttribute(node, name) {
	return node.attributes.some((a) => a.type === 'Attribute' && a.name === name);
}

/** @param {ElementLike} node */
export function hasSpread(node) {
	return node.attributes.some((a) => a.type === 'SpreadAttribute');
}

/**
 * Declarations written inline on an element (`style="…"` and `style:prop`
 * directives) with static values.
 * @param {ElementLike} node
 * @returns {DeclarationLike[]}
 */
export function inlineDeclarations(node) {
	/** @type {DeclarationLike[]} */
	const out = [];
	for (const attr of node.attributes) {
		if (attr.type === 'Attribute' && attr.name === 'style') {
			const text = staticText(attr.value);
			if (text == null) continue;
			for (const chunk of text.split(';')) {
				const i = chunk.indexOf(':');
				if (i < 0) continue;
				out.push({
					property: chunk.slice(0, i).trim(),
					value: chunk.slice(i + 1).trim(),
					start: attr.start
				});
			}
		} else if (attr.type === 'StyleDirective' && attr.value !== true) {
			const value = staticText(attr.value);
			if (value == null) continue;
			out.push({ property: attr.name, value, start: attr.start });
		}
	}
	return out;
}
