export const DATA_ATTRIBUTE = 'data-tsu-data';
export const DATA_KINDS = /** @type {const} */ (['color', 'size']);
const DATA_COLOR = 'var(--accent)';

const COLOR_PROPS = /^(?:color|background|background-color|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?-color|border-color|outline-color|fill|stroke|accent-color|caret-color|text-decoration-color|column-rule-color)$/;
const SIZE_PROPS =
	/^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|font-size|line-height|letter-spacing|gap|row-gap|column-gap|(?:padding|margin)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?-width|border-width|(?:border-(?:(?:top|bottom|start|end)-(?:left|right|start|end)-)?radius))$/;
const COLOR_VALUE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const COLOR_NAME = /^(?!(?:inherit|initial|unset|revert|revert-layer|none|auto|normal)$)[a-z]+$/i;
const SIZE_VALUE = /^-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|ch|ex|%|vw|vh|vmin|vmax|svh|dvh|lvh|cqw|cqh|cqi)?$|^calc\(/i;

/**
 * Which kind of consumer value an inline declaration carries, if any.
 * @param {string} prop
 * @param {string} value
 * @returns {'color' | 'size' | null}
 */
function kindOf(prop, value) {
	const p = prop.trim().toLowerCase();
	const v = value.trim();
	if (p.startsWith('--')) return COLOR_VALUE.test(v) || COLOR_NAME.test(v) ? 'color' : SIZE_VALUE.test(v) ? 'size' : null;
	if (COLOR_PROPS.test(p)) return 'color';
	if (SIZE_PROPS.test(p)) return 'size';
	return null;
}

/** @param {string} style */
function declarations(style) {
	/** @type {{ prop: string, value: string, text: string }[]} */
	const out = [];
	let depth = 0;
	let quote = '';
	let from = 0;
	const push = (/** @type {number} */ to) => {
		const text = style.slice(from, to);
		const i = text.indexOf(':');
		if (text.trim()) out.push({ prop: i < 0 ? text : text.slice(0, i), value: i < 0 ? '' : text.slice(i + 1), text });
		from = to + 1;
	};
	for (let i = 0; i < style.length; i++) {
		const c = style[i];
		if (quote) {
			if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '(') depth++;
		else if (c === ')') depth = Math.max(0, depth - 1);
		else if (c === ';' && depth === 0) push(i);
	}
	push(style.length);
	return out;
}

const decodeAttr = (/** @type {string} */ s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const encodeAttr = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * The consumer-data allowance for cssdiff tokens: on an element marked `data-tsu-data="color"` (or `size`, or both),
 * the colour (or size) declarations of its own inline style are consumer data, not the kit's or the app's design
 * choices. In the copy cssdiff tokens reads, a colour becomes the accent token, so what the stylesheets derive from it
 * (`currentColor` mixes) is checked against the scale as the accent's; a size is removed. What the stylesheets set is
 * still checked, on that element too. A mark on an element whose inline style carries no value of a kind it lists, or with an unknown kind,
 * is a misuse.
 * @param {string} html
 * @returns {{ html: string, misuse: { element: string, message: string }[] }}
 */
export function allowData(html) {
	/** @type {{ element: string, message: string }[]} */
	const misuse = [];
	if (!html.includes(DATA_ATTRIBUTE)) return { html, misuse };
	const tagRe = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)(\s*\/?)>/gi;
	const out = html.replace(tagRe, (whole, _raw, tag, attrs, end) => {
		if (!tag || !attrs.includes(DATA_ATTRIBUTE)) return whole;
		/** @type {Map<string, string>} */
		const map = new Map();
		const attrRe = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
		let a;
		while ((a = attrRe.exec(attrs))) map.set(a[1].toLowerCase(), decodeAttr(a[2] ?? a[3] ?? a[4] ?? ''));
		if (!map.has(DATA_ATTRIBUTE)) return whole;
		const element = `${tag.toLowerCase()}${map.get('id') ? `#${map.get('id')}` : ''}${(map.get('class') ?? '').split(/\s+/).filter((c) => c && !/^svelte-/.test(c)).map((c) => `.${c}`).join('')}`;
		const kinds = (map.get(DATA_ATTRIBUTE) ?? '').split(/\s+/).filter(Boolean);
		const unknown = kinds.filter((k) => !DATA_KINDS.includes(/** @type {any} */ (k)));
		if (!kinds.length || unknown.length) {
			misuse.push({ element, message: `${DATA_ATTRIBUTE}="${kinds.join(' ')}" names ${kinds.length ? `an unknown kind ${unknown.join(', ')}` : 'no kind'} (color, size)` });
			return whole;
		}
		const decls = declarations(map.get('style') ?? '');
		const kept = decls.flatMap((d) => {
			const kind = kindOf(d.prop, d.value);
			if (!kind || !kinds.includes(kind)) return [d.text.trim()];
			return kind === 'color' ? [`${d.prop.trim()}: ${DATA_COLOR}`] : [];
		});
		const carried = new Set(decls.map((d) => kindOf(d.prop, d.value)));
		const empty = kinds.filter((k) => !carried.has(/** @type {any} */ (k)));
		if (empty.length) {
			misuse.push({
				element,
				message: `${DATA_ATTRIBUTE}="${kinds.join(' ')}" on an element whose inline style carries no ${empty.join(' or ')} value: the allowance covers consumer values only, never the kit's or the app's own styles`
			});
		}
		if (!decls.some((d) => kinds.includes(/** @type {string} */ (kindOf(d.prop, d.value))))) return whole;
		const style = kept.join('; ');
		const rest = attrs.replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/i, '');
		return `<${tag}${rest}${style ? ` style="${encodeAttr(style)}"` : ''}${end}>`;
	});
	return { html: out, misuse };
}
