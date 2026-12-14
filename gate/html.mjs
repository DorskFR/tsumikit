const VOID = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'source',
	'track',
	'wbr'
]);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const IMPLIED_END = {
	li: ['li'],
	p: ['p'],
	option: ['option'],
	tr: ['tr'],
	td: ['td', 'th'],
	th: ['td', 'th'],
	dt: ['dt', 'dd'],
	dd: ['dt', 'dd']
};

/**
 * @typedef {{ tag: string, attrs: Map<string, string>, raw: Map<string, string>, children: Node[], parent: Element | null }} Element
 * @typedef {Element | { text: string }} Node
 */

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** @param {string} s */
export function decode(s) {
	return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
		if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
		return ENTITIES[/** @type {keyof typeof ENTITIES} */ (e.toLowerCase())] ?? m;
	});
}

/**
 * Parses an HTML fragment or document into a light tree: enough to match selectors and read attributes.
 * @param {string} html
 * @returns {Element}
 */
export function parse(html) {
	/** @type {Element} */
	const root = { tag: '#root', attrs: new Map(), raw: new Map(), children: [], parent: null };
	let current = root;
	const tagRe = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
	let last = 0;
	let m;
	while ((m = tagRe.exec(html))) {
		if (m.index > last) current.children.push({ text: decode(html.slice(last, m.index)) });
		last = tagRe.lastIndex;
		if (m[1]) {
			const tag = m[1].toLowerCase();
			let el = /** @type {Element | null} */ (current);
			while (el && el.tag !== tag) el = el.parent;
			if (el?.parent) current = el.parent;
			continue;
		}
		if (!m[2]) continue;
		const tag = m[2].toLowerCase();
		const closes = IMPLIED_END[/** @type {keyof typeof IMPLIED_END} */ (tag)];
		if (closes && closes.includes(current.tag) && current.parent) current = current.parent;
		/** @type {Element} */
		const el = { tag, attrs: new Map(), raw: new Map(), children: [], parent: current };
		const attrRe = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
		let a;
		while ((a = attrRe.exec(m[3]))) {
			const raw = a[2] ?? a[3] ?? a[4] ?? '';
			const name = a[1].toLowerCase();
			el.raw.set(name, raw);
			el.attrs.set(name, decode(raw));
		}
		current.children.push(el);
		if (RAW.has(tag) && !m[4]) {
			const end = html.toLowerCase().indexOf(`</${tag}`, last);
			const stop = end === -1 ? html.length : end;
			if (stop > last) el.children.push({ text: tag === 'textarea' || tag === 'title' ? decode(html.slice(last, stop)) : html.slice(last, stop) });
			tagRe.lastIndex = stop;
			last = stop;
			continue;
		}
		if (!VOID.has(tag) && !m[4]) current = el;
	}
	if (last < html.length) current.children.push({ text: decode(html.slice(last)) });
	return root;
}

/**
 * @param {Element} root
 * @returns {Generator<Element>}
 */
export function* elements(root) {
	for (const child of root.children) {
		if ('tag' in child) {
			yield child;
			yield* elements(child);
		}
	}
}

/** @param {Element} el */
export function textContent(el) {
	let out = '';
	for (const child of el.children) {
		if ('text' in child) out += child.text;
		else if (child.tag !== 'script' && child.tag !== 'style' && child.tag !== 'template') out += textContent(child);
	}
	return out;
}

/**
 * @typedef {{ tag?: string, id?: string, classes: string[], attrs: { name: string, op?: string, value?: string }[], not: Compound[] }} Compound
 * @typedef {{ compound: Compound, combinator: ' ' | '>' | null }} Step
 */

/**
 * @param {string} src
 * @param {{ i: number }} pos
 * @returns {Compound}
 */
function parseCompound(src, pos) {
	/** @type {Compound} */
	const c = { classes: [], attrs: [], not: [] };
	const ident = () => {
		const m = /^(?:\\.|[\w-])+/.exec(src.slice(pos.i));
		if (!m) throw new Error(`bad selector "${src}" at ${pos.i}`);
		pos.i += m[0].length;
		return m[0].replace(/\\(.)/g, '$1');
	};
	const start = pos.i;
	while (pos.i < src.length) {
		const ch = src[pos.i];
		if (ch === '*') pos.i++;
		else if (/[\w-]/.test(ch) && pos.i === start) c.tag = ident().toLowerCase();
		else if (ch === '#') {
			pos.i++;
			c.id = ident();
		} else if (ch === '.') {
			pos.i++;
			c.classes.push(ident());
		} else if (ch === '[') {
			const m = /^\[\s*([\w:-]+)\s*(?:([~^$*|]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+))\s*)?\]/.exec(src.slice(pos.i));
			if (!m) throw new Error(`bad attribute selector in "${src}"`);
			c.attrs.push({ name: m[1].toLowerCase(), op: m[2], value: m[3] ?? m[4] ?? m[5] });
			pos.i += m[0].length;
		} else if (src.startsWith(':not(', pos.i)) {
			pos.i += 5;
			c.not.push(parseCompound(src, pos));
			if (src[pos.i] !== ')') throw new Error(`unclosed :not( in "${src}"`);
			pos.i++;
		} else break;
	}
	if (pos.i === start) throw new Error(`bad selector "${src}" at ${pos.i}`);
	return c;
}

/**
 * Supported: type, *, #id, .class, [attr], [attr=|~=|^=|$=|*=|="v"], :not(compound), descendant and child
 * combinators, selector lists.
 * @param {string} selector
 * @returns {Step[][]}
 */
export function parseSelector(selector) {
	return selector.split(',').map((part) => {
		const src = part.trim();
		/** @type {Step[]} */
		const steps = [];
		const pos = { i: 0 };
		/** @type {' ' | '>' | null} */
		let combinator = null;
		while (pos.i < src.length) {
			steps.push({ compound: parseCompound(src, pos), combinator });
			const ws = /^\s*(>)?\s*/.exec(src.slice(pos.i));
			if (!ws || ws[0].length === 0) {
				if (pos.i < src.length) throw new Error(`unsupported selector "${src}"`);
				break;
			}
			pos.i += ws[0].length;
			combinator = ws[1] ? '>' : ' ';
		}
		if (!steps.length) throw new Error(`empty selector in "${selector}"`);
		return steps;
	});
}

/**
 * @param {Element} el
 * @param {Compound} c
 * @returns {boolean}
 */
function matchCompound(el, c) {
	if (c.tag && el.tag !== c.tag) return false;
	if (c.id && el.attrs.get('id') !== c.id) return false;
	if (c.classes.length) {
		const cls = (el.attrs.get('class') ?? '').split(/\s+/);
		if (!c.classes.every((k) => cls.includes(k))) return false;
	}
	for (const a of c.attrs) {
		const v = el.attrs.get(a.name);
		if (v === undefined) return false;
		if (!a.op) continue;
		const want = a.value ?? '';
		if (a.op === '=' && v !== want) return false;
		if (a.op === '~=' && !v.split(/\s+/).includes(want)) return false;
		if (a.op === '^=' && !v.startsWith(want)) return false;
		if (a.op === '$=' && !v.endsWith(want)) return false;
		if (a.op === '*=' && !v.includes(want)) return false;
		if (a.op === '|=' && v !== want && !v.startsWith(`${want}-`)) return false;
	}
	return !c.not.some((n) => matchCompound(el, n));
}

/**
 * @param {Element} el
 * @param {Step[]} steps
 * @param {number} i
 * @returns {boolean}
 */
function matchSteps(el, steps, i) {
	if (!matchCompound(el, steps[i].compound)) return false;
	if (i === 0) return true;
	const comb = steps[i].combinator;
	let p = el.parent;
	if (comb === '>') return !!p && p.tag !== '#root' && matchSteps(p, steps, i - 1);
	while (p && p.tag !== '#root') {
		if (matchSteps(p, steps, i - 1)) return true;
		p = p.parent;
	}
	return false;
}

/**
 * @param {Element} root
 * @param {string} selector
 * @returns {Element[]}
 */
export function querySelectorAll(root, selector) {
	const lists = parseSelector(selector);
	const out = [];
	for (const el of elements(root)) {
		if (lists.some((steps) => matchSteps(el, steps, steps.length - 1))) out.push(el);
	}
	return out;
}

/** @param {Element} el */
export function describe(el) {
	const id = el.attrs.get('id');
	const cls = (el.attrs.get('class') ?? '').split(/\s+/).filter((c) => c && !c.startsWith('svelte-'));
	return `${el.tag}${id ? `#${id}` : ''}${cls.length ? `.${cls.slice(0, 3).join('.')}` : ''}`;
}
