import { inlineDeclarations, walkDeclarations } from '../context.mjs';

/**
 * @typedef {import('../context.mjs').Context} Context
 * @typedef {import('../context.mjs').MarkupNode} MarkupNode
 * @typedef {import('../context.mjs').ElementLike} ElementLike
 * @typedef {import('../context.mjs').DeclarationLike} DeclarationLike
 * @typedef {{ sources: string[], headers: string[], shells: string[], actionProps: string[] }} Composition
 * @typedef {{ tag: string, classes: Set<string>, id: string | null }} ElementFacts
 * @typedef {ElementFacts | symbol} ChainLink
 * @typedef {{ node: MarkupNode, chain: ChainLink[], pageLevel: boolean }} Governed
 * @typedef {{ shell: MarkupNode, shellName: string, nodes: Governed[] }} ShellRegion
 * @typedef {{ id: string, target: string, start: number }} StaticAction
 */

/** @type {Readonly<Composition>} */
export const DEFAULT_COMPOSITION = Object.freeze({
	sources: ['@dorsk/tsumikit'],
	headers: ['DetailHeader', 'ActionBar'],
	shells: ['PageShell'],
	actionProps: ['primary', 'secondary']
});

/**
 * Defaults extended (never replaced) by a consumer's `composition` config.
 * @param {Partial<Record<keyof Composition, unknown>>} [extra]
 * @returns {Composition}
 */
export function resolveComposition(extra = {}) {
	const keys = /** @type {(keyof Composition)[]} */ (Object.keys(DEFAULT_COMPOSITION));
	const unknown = Object.keys(extra).filter((k) => !keys.includes(/** @type {keyof Composition} */ (k)));
	if (unknown.length) throw new Error(`unknown composition key(s): ${unknown.join(', ')}`);
	/** @type {Partial<Composition>} */
	const out = {};
	for (const key of keys) {
		const add = extra[key] ?? [];
		if (!Array.isArray(add) || add.some((v) => typeof v !== 'string' || !v)) {
			throw new Error(`composition.${key} must be an array of names`);
		}
		out[key] = [...new Set([...DEFAULT_COMPOSITION[key], ...add])];
	}
	return /** @type {Composition} */ (out);
}

const BUTTONS = new Set(['Button', 'IconButton', 'SplitButton', 'ButtonGroup', 'CopyButton', 'FileButton']);
const LINKS = new Set(['Link']);
export const TEXT_TAGS = new Set([
	'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'nav', 'dl', 'dt', 'dd', 'figcaption', 'label',
	'small', 'strong', 'em', 'blockquote', 'span', 'li', 'td', 'th', 'caption', 'legend'
]);
const SECTIONING = new Set(['section', 'article']);
const BLANK = new Set(['Comment', 'ConstTag', 'DebugTag', 'SnippetBlock']);
const TRANSPARENT = new Set(['IfBlock', 'KeyBlock', 'AwaitBlock']);
export const BOUNDARY = Symbol('component');
export const UNKNOWN = Symbol('unknown');

/** @type {WeakMap<Context, ReturnType<typeof analyse>>} */
const cache = new WeakMap();

/** @param {Context} ctx */
export function composition(ctx) {
	let an = cache.get(ctx);
	if (!an) {
		an = analyse(ctx);
		cache.set(ctx, an);
	}
	return an;
}

/** @param {any} node */
function propName(node) {
	return node?.type === 'Identifier' ? node.name : node?.type === 'Literal' ? String(node.value) : null;
}

/** @param {Context} ctx */
function analyse(ctx) {
	const cfg = ctx.options.composition ?? resolveComposition();
	/** @type {Map<string, string>} local binding -> kit export name or `specifier#export` */
	const locals = new Map();
	/** @type {Set<string>} */
	const namespaces = new Set();
	/** @type {Map<string, any>} */
	const consts = new Map();
	/** @type {Set<string>} */
	const ambiguous = new Set();
	/** @param {string} name @param {any} init */
	const declare = (name, init) => {
		if (consts.has(name)) ambiguous.add(name);
		consts.set(name, init);
	};

	for (const script of [ctx.module, ctx.instance]) {
		if (!script) continue;
		for (const statement of /** @type {any} */ (script.content).body) {
			if (statement.type === 'ImportDeclaration') {
				const from = String(statement.source.value);
				const kit = cfg.sources.some((s) => from === s || from.startsWith(`${s}/`));
				for (const spec of statement.specifiers) {
					const local = spec.local.name;
					if (spec.type === 'ImportNamespaceSpecifier') {
						if (kit) namespaces.add(local);
						continue;
					}
					const imported = spec.type === 'ImportDefaultSpecifier' ? 'default' : propName(spec.imported);
					if (kit && imported) locals.set(local, imported);
					else if (imported) locals.set(local, `${from}#${imported}`);
				}
				continue;
			}
			const decl = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
			if (decl?.type !== 'VariableDeclaration' || decl.kind !== 'const') continue;
			for (const d of decl.declarations) if (d.id.type === 'Identifier' && d.init) declare(d.id.name, d.init);
		}
	}

	/** @type {Map<string, any>} */
	const snippets = new Map();
	/** @param {any} node */
	const collect = (node) => {
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node)) return node.forEach(collect);
		if (node.type === 'SnippetBlock') {
			const name = node.expression.name;
			snippets.set(name, snippets.has(name) ? null : node);
		}
		if (node.type === 'ConstTag') {
			for (const d of node.declaration.declarations) if (d.id.type === 'Identifier') declare(d.id.name, d.init);
		}
		for (const key of ['nodes', 'fragment', 'consequent', 'alternate', 'body', 'fallback', 'pending', 'then', 'catch']) {
			if (node[key]) collect(node[key]);
		}
	};
	collect(ctx.fragment);
	for (const name of ambiguous) consts.delete(name);

	for (let changed = true; changed; ) {
		changed = false;
		for (const [name, init] of consts) {
			if (locals.has(name)) continue;
			const key = bindingKey(init);
			if (key) {
				locals.set(name, key);
				changed = true;
			}
		}
	}

	/** @param {any} expr @returns {string | null} */
	function bindingKey(expr) {
		if (expr?.type === 'Identifier') return locals.get(expr.name) ?? null;
		if (expr?.type === 'MemberExpression' && !expr.computed && expr.object.type === 'Identifier') {
			return namespaces.has(expr.object.name) ? expr.property.name : null;
		}
		return null;
	}

	/** @param {any} node @returns {string | null} */
	function componentKey(node) {
		if (node.type === 'Component') {
			const [head, ...rest] = node.name.split('.');
			if (rest.length === 1 && namespaces.has(head)) return rest[0];
			return rest.length ? null : (locals.get(node.name) ?? null);
		}
		if (node.type === 'SvelteComponent') return bindingKey(node.expression);
		return null;
	}

	return {
		cfg,
		consts,
		/** The kit export a component node renders, or null. @param {any} node */
		kitName(node) {
			const key = componentKey(node);
			return key && !key.includes('#') ? (key === 'default' ? node.name : key) : null;
		},
		/** @param {any} node */
		isHeader: (node) => matchesRole(componentKey(node), cfg.headers),
		/** @param {any} node */
		isShell: (node) => matchesRole(componentKey(node), cfg.shells),
		/**
		 * `button` for kit buttons and raw buttons, `link` for kit links and `<a href>`.
		 * @param {any} node
		 * @returns {'button' | 'link' | null}
		 */
		actionKind(node) {
			if (node.type === 'RegularElement') {
				if (node.name === 'button') return 'button';
				if (node.name === 'input') {
					const type = staticAttr(node, 'type');
					return type === 'button' || type === 'submit' || type === 'reset' ? 'button' : null;
				}
				if (node.name === 'a' && node.attributes.some((/** @type {any} */ a) => a.type === 'Attribute' && a.name === 'href')) return 'link';
				return null;
			}
			const key = componentKey(node);
			if (key && BUTTONS.has(key)) return 'button';
			if (key && LINKS.has(key)) return 'link';
			return null;
		},
		/**
		 * `<Local>`, plus the kit export when the import was renamed.
		 * @param {any} node
		 */
		label(node) {
			const local = node.type === 'SvelteComponent' ? 'svelte:component' : node.name;
			const key = componentKey(node);
			return key && key !== local && !local.endsWith(`.${key}`) && !key.includes('#') ? `<${local}> (${key})` : `<${local}>`;
		},
		/** @param {any} renderTag */
		snippetFor(renderTag) {
			let expr = renderTag.expression;
			if (expr.type === 'ChainExpression') expr = expr.expression;
			if (expr.type !== 'CallExpression' || expr.callee.type !== 'Identifier') return null;
			return snippets.get(expr.callee.name) ?? null;
		}
	};
}

/** @param {string | null} key @param {string[]} names */
function matchesRole(key, names) {
	return key != null && names.includes(key);
}

/** @param {any} node @param {string} name */
function staticAttr(node, name) {
	const attr = node.attributes.find((/** @type {any} */ a) => a.type === 'Attribute' && a.name === name);
	if (!attr) return null;
	if (attr.value === true) return '';
	const parts = Array.isArray(attr.value) ? attr.value : [attr.value];
	return parts.every((/** @type {any} */ p) => p.type === 'Text') ? parts.map((/** @type {any} */ p) => p.data).join('') : null;
}

/** @param {any} node */
export function isBlank(node) {
	return BLANK.has(node.type) || (node.type === 'Text' && !node.data.trim());
}

/**
 * The nodes that render in place of `nodes`: blocks are opened (every branch),
 * local snippets are inlined, `{#each}` bodies only when `loops` is set.
 * @param {ReturnType<typeof analyse>} an
 * @param {any[]} nodes
 * @param {{ loops?: boolean, seen?: Set<any> }} [options]
 * @returns {any[]}
 */
export function rendered(an, nodes, { loops = false, seen = new Set() } = {}) {
	/** @type {any[]} */
	const out = [];
	for (const node of nodes) {
		if (isBlank(node) || node.type === 'Text' || node.type === 'HtmlTag') continue;
		switch (node.type) {
			case 'IfBlock':
				out.push(...rendered(an, node.consequent.nodes, { loops, seen }));
				if (node.alternate) out.push(...rendered(an, node.alternate.nodes, { loops, seen }));
				break;
			case 'KeyBlock':
				out.push(...rendered(an, node.fragment.nodes, { loops, seen }));
				break;
			case 'AwaitBlock':
				for (const key of ['pending', 'then', 'catch']) {
					if (node[key]) out.push(...rendered(an, node[key].nodes, { loops, seen }));
				}
				break;
			case 'EachBlock':
				if (!loops) break;
				out.push(...rendered(an, node.body.nodes, { loops, seen }));
				if (node.fallback) out.push(...rendered(an, node.fallback.nodes, { loops, seen }));
				break;
			case 'RenderTag': {
				const snippet = an.snippetFor(node);
				if (snippet && !seen.has(snippet)) {
					out.push(...rendered(an, snippet.body.nodes, { loops, seen: new Set([...seen, snippet]) }));
				}
				break;
			}
			default:
				out.push(node);
		}
	}
	return out;
}

/**
 * Content a component receives: its children plus the bodies of snippets passed
 * as props inside it.
 * @param {ReturnType<typeof analyse>} an
 * @param {any} component
 * @param {{ loops?: boolean }} [options]
 */
export function slotted(an, component, options = {}) {
	const nodes = component.fragment?.nodes ?? [];
	const out = rendered(an, nodes, options);
	for (const node of nodes) {
		if (node.type === 'SnippetBlock') out.push(...rendered(an, node.body.nodes, options));
	}
	return out;
}

/**
 * Depth-first walk that hands `cb` every markup node with the sibling frames
 * leading to it (outermost first).
 * @param {Context} ctx
 * @param {(node: any, path: { nodes: any[], index: number, node: any }[]) => void} cb
 */
export function walkWithPath(ctx, cb) {
	if (!ctx.fragment) return;
	/** @param {any[]} nodes @param {{ nodes: any[], index: number, node: any }[]} parents */
	const visit = (nodes, parents) => {
		nodes.forEach((node, index) => {
			const path = [...parents, { nodes, index, node }];
			cb(node, path);
			for (const key of ['fragment', 'consequent', 'alternate', 'body', 'fallback', 'pending', 'then', 'catch']) {
				if (node[key]?.nodes) visit(node[key].nodes, path);
			}
		});
	};
	visit(ctx.fragment.nodes, []);
}

/**
 * The node rendered right before (`dir` -1) or after (+1) the last node of
 * `path`, climbing out of if/key/await blocks but never out of a loop or snippet.
 * @param {{ nodes: any[], index: number, node: any }[]} path
 * @param {1 | -1} dir
 */
export function neighbour(path, dir) {
	for (let level = path.length - 1; level >= 0; level--) {
		const { nodes, index } = path[level];
		for (let j = index + dir; j >= 0 && j < nodes.length; j += dir) {
			if (!isBlank(nodes[j])) return nodes[j];
		}
		const parent = path[level - 1]?.node;
		if (!parent || !TRANSPARENT.has(parent.type)) return null;
	}
	return null;
}

/** @param {any} node @returns {ElementFacts} */
function facts(node) {
	/** @type {Set<string>} */
	const classes = new Set();
	for (const attr of node.attributes) {
		if (attr.type === 'ClassDirective') classes.add(attr.name);
		if (attr.type !== 'Attribute' || attr.name !== 'class' || attr.value === true) continue;
		const parts = Array.isArray(attr.value) ? attr.value : [attr.value];
		const text = parts.map((/** @type {any} */ p) => (p.type === 'Text' ? p.data : '\0')).join('');
		for (const token of text.split(/\s+/)) if (token && !token.includes('\0')) classes.add(token);
	}
	return { tag: node.name, classes, id: staticAttr(node, 'id') };
}

/** @param {any} node */
export function classAttribute(node) {
	return node.attributes.find((/** @type {any} */ a) => a.type === 'Attribute' && a.name === 'class') ?? null;
}

/** @param {any} node */
export function staticClasses(node) {
	return facts(node).classes;
}

/**
 * Every managed shell in the file with the nodes it lays out. `pageLevel` marks
 * the shell's direct children and the `<section>`/`<article>` elements directly
 * under them. Loops are followed (their markup is static); nested shells are
 * their own region.
 * @param {Context} ctx
 * @returns {ShellRegion[]}
 */
export function shellRegions(ctx) {
	const an = composition(ctx);
	/** @type {ShellRegion[]} */
	const regions = [];
	walkWithPath(ctx, (node) => {
		if (!an.isShell(node)) return;
		/** @type {Governed[]} */
		const governed = [];
		/**
		 * @param {any[]} nodes
		 * @param {ChainLink[]} chain
		 * @param {boolean} pageLevel
		 */
		const visit = (nodes, chain, pageLevel) => {
			for (const child of rendered(an, nodes, { loops: true })) {
				if (an.isShell(child)) continue;
				if (child.type === 'RegularElement') {
					const own = facts(child);
					governed.push({ node: child, chain: [own, ...chain], pageLevel });
					visit(child.fragment.nodes, [own, ...chain], pageLevel && SECTIONING.has(child.name));
				} else if (child.fragment) {
					governed.push({ node: child, chain, pageLevel });
					const inner = [BOUNDARY, ...chain];
					visit(child.fragment.nodes, inner, false);
					for (const n of child.fragment.nodes) {
						if (n.type === 'SnippetBlock') visit(n.body.nodes, [UNKNOWN], false);
					}
				}
			}
		};
		visit(node.fragment.nodes, [BOUNDARY, UNKNOWN], true);
		for (const n of node.fragment.nodes) {
			if (n.type === 'SnippetBlock') visit(n.body.nodes, [BOUNDARY, UNKNOWN], true);
		}
		regions.push({ shell: node, shellName: an.label(node), nodes: governed });
	});
	return regions;
}

/**
 * Parses a selector list into compound chains, or null when any part is beyond
 * what can be matched statically (globals, nesting, siblings, attributes,
 * functional pseudo-classes, pseudo-elements).
 * @param {string} text
 */
function parseSelectors(text) {
	if (/[[(&+~]|::|:global|\\/.test(text)) return null;
	/** @type {{ combinator: string, tag: string | null, classes: string[], id: string | null }[][]} */
	const out = [];
	for (const selector of text.split(',')) {
		const tokens = selector.replace(/>/g, ' > ').trim().split(/\s+/);
		/** @type {{ combinator: string, tag: string | null, classes: string[], id: string | null }[]} */
		const compounds = [];
		let combinator = ' ';
		for (const token of tokens) {
			if (token === '>') {
				combinator = '>';
				continue;
			}
			const m = /^([a-zA-Z][\w-]*|\*)?((?:[.#][\w-]+)*)$/.exec(token.replace(/:[\w-]+/g, ''));
			if (!m) return null;
			const parts = m[2].match(/[.#][\w-]+/g) ?? [];
			compounds.push({
				combinator,
				tag: m[1] && m[1] !== '*' ? m[1].toLowerCase() : null,
				classes: parts.filter((p) => p[0] === '.').map((p) => p.slice(1)),
				id: parts.find((p) => p[0] === '#')?.slice(1) ?? null
			});
			combinator = ' ';
		}
		if (!compounds.length) return null;
		out.push(compounds);
	}
	return out;
}

/** @param {{ tag: string | null, classes: string[], id: string | null }} compound @param {ChainLink} link */
function compoundMatches(compound, link) {
	if (typeof link === 'symbol') return false;
	if (compound.tag && compound.tag !== link.tag) return false;
	if (compound.id && compound.id !== link.id) return false;
	return compound.classes.every((c) => link.classes.has(c));
}

/**
 * @param {{ combinator: string, tag: string | null, classes: string[], id: string | null }[]} compounds
 * @param {ChainLink[]} chain element first, then its ancestors
 */
function selectorMatches(compounds, chain) {
	/** @param {number} ci @param {number} pos @returns {boolean} */
	const rest = (ci, pos) => {
		if (ci === 0) return true;
		const prev = compounds[ci - 1];
		if (compounds[ci].combinator === '>') {
			const parent = chain[pos + 1];
			return compoundMatches(prev, parent) && rest(ci - 1, pos + 1);
		}
		for (let k = pos + 1; k < chain.length; k++) {
			if (chain[k] === UNKNOWN) return false;
			if (compoundMatches(prev, chain[k]) && rest(ci - 1, k)) return true;
		}
		return false;
	};
	const last = compounds.length - 1;
	return compoundMatches(compounds[last], chain[0]) && rest(last, 0);
}

/**
 * Scoped `<style>` declarations whose innermost selector provably matches the
 * element at the head of `chain`.
 * @param {Context} ctx
 * @param {ChainLink[]} chain
 */
export function matchingDeclarations(ctx, chain) {
	/** @type {DeclarationLike[]} */
	const out = [];
	walkDeclarations(ctx, (declaration, { selectors }) => {
		const innermost = selectors.at(-1);
		if (!innermost || selectors.length > 1) return;
		const parsed = parseSelectors(innermost);
		if (!parsed?.some((compounds) => selectorMatches(compounds, chain))) return;
		out.push({ property: declaration.property, value: declaration.value, start: declaration.start });
	});
	return out;
}

/**
 * Inline and matching scoped declarations for a governed node.
 * @param {Context} ctx
 * @param {Governed} governed
 */
export function declarationsFor(ctx, governed) {
	const { node, chain } = governed;
	if (node.type !== 'RegularElement' && node.type !== 'Component') return [];
	const inline = inlineDeclarations(node);
	return node.type === 'RegularElement' ? [...inline, ...matchingDeclarations(ctx, chain)] : inline;
}

/** @param {any} node */
function unwrap(node) {
	while (node && /^TS(As|Satisfies|NonNull)Expression$/.test(node.type)) node = node.expression;
	return node;
}

/** @param {any} node @returns {string | null} */
function literalText(node) {
	node = unwrap(node);
	if (node?.type === 'Literal' && (typeof node.value === 'string' || typeof node.value === 'number')) return String(node.value);
	if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked;
	return null;
}

const MAX_ALTERNATIVES = 64;

/**
 * Every statically provable set of actions an expression can produce; branches
 * of a conditional are separate alternatives. Unprovable parts contribute
 * nothing; null when nothing about the expression is provable.
 * @param {ReturnType<typeof analyse>} an
 * @param {any} expr
 * @param {number} [depth]
 * @returns {StaticAction[][] | null}
 */
export function staticActions(an, expr, depth = 0) {
	expr = unwrap(expr);
	if (!expr || depth > 8) return null;
	const sub = (/** @type {any} */ e) => staticActions(an, e, depth + 1) ?? [[]];
	switch (expr.type) {
		case 'ArrayExpression': {
			/** @type {StaticAction[][]} */
			let alts = [[]];
			for (const el of expr.elements) {
				if (!el) continue;
				if (el.type === 'SpreadElement') {
					const spread = sub(el.argument);
					alts = alts.flatMap((a) => spread.map((s) => [...a, ...s])).slice(0, MAX_ALTERNATIVES);
					continue;
				}
				const item = staticAction(an, el, depth + 1);
				if (item) alts = alts.map((a) => [...a, item]);
			}
			return alts;
		}
		case 'ObjectExpression': {
			const item = staticAction(an, expr, depth + 1);
			return item ? [[item]] : null;
		}
		case 'Identifier':
			return an.consts.has(expr.name) ? staticActions(an, an.consts.get(expr.name), depth + 1) : null;
		case 'ConditionalExpression':
			return [...sub(expr.consequent), ...sub(expr.alternate)].slice(0, MAX_ALTERNATIVES);
		case 'LogicalExpression':
			return expr.operator === '&&'
				? [...sub(expr.right), []]
				: [...sub(expr.left), ...sub(expr.right)].slice(0, MAX_ALTERNATIVES);
		default:
			return null;
	}
}

/**
 * @param {ReturnType<typeof analyse>} an
 * @param {any} node
 * @param {number} depth
 * @returns {StaticAction | null}
 */
function staticAction(an, node, depth) {
	node = unwrap(node);
	if (node?.type === 'Identifier' && an.consts.has(node.name) && depth <= 8) {
		const item = staticAction(an, an.consts.get(node.name), depth + 1);
		return item && { ...item, start: node.start };
	}
	if (node?.type !== 'ObjectExpression') return null;
	if (node.properties.some((/** @type {any} */ p) => p.type !== 'Property')) return null;
	/** @param {string} name */
	const prop = (name) =>
		node.properties.find((/** @type {any} */ p) => !p.computed && propName(p.key) === name);
	const idProp = prop('id');
	const id = idProp ? literalText(idProp.value) : null;
	if (id == null) return null;
	const targetProp = prop('target');
	const target = targetProp ? literalText(targetProp.value) : '';
	if (target == null) return null;
	return { id, target, start: node.start };
}
