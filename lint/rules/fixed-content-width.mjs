import { declarationsFor, shellRegions } from './composition.mjs';

const WIDTH = new Set(['width', 'min-width', 'inline-size', 'min-inline-size']);
const LENGTH = /(?<![\w.-])(\d*\.?\d+)(px|rem|em)(?![\w%])/g;
const ICON_SIZES = /** @type {const} */ ([
	['--icon-xs', 0.75],
	['--icon-sm', 0.875],
	['--icon-md', 1],
	['--icon-lg', 1.25],
	['--icon-xl', 1.5]
]);
const MEDIA = new Set(['img', 'svg', 'picture', 'video', 'canvas']);

/** @param {string} value */
function stripFluid(value) {
	let out = value;
	for (let prev = ''; prev !== out; ) {
		prev = out;
		out = out.replace(/\b(var|env|url|min|max|clamp)\((?:[^)(]|\([^)(]*\))*\)/gi, ' ');
	}
	return out;
}

/** @param {number} amount @param {string} unit */
function iconToken(amount, unit) {
	const rem = unit === 'px' ? amount / 16 : amount;
	return ICON_SIZES.find(([, v]) => Math.abs(v - rem) < 1e-6)?.[0] ?? null;
}

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'fixed-content-width',
	description: 'width/min-width in px/rem/em on content inside a managed shell (max-width and size tokens are fine)',
	check(ctx) {
		/** @type {Set<number>} */
		const reported = new Set();
		for (const { shellName, nodes } of shellRegions(ctx)) {
			for (const governed of nodes) {
				for (const d of declarationsFor(ctx, governed)) {
					if (!WIDTH.has(d.property) || reported.has(d.start)) continue;
					const fixed = [...stripFluid(d.value).matchAll(LENGTH)].find(
						(m) => !(m[2] === 'px' && Number(m[1]) <= 1) && Number(m[1]) > 0
					);
					if (!fixed) continue;
					reported.add(d.start);
					const token = iconToken(Number(fixed[1]), fixed[2]);
					const media = governed.node.type === 'RegularElement' && MEDIA.has(governed.node.name);
					const hint = token
						? `use var(${token})`
						: media
							? 'use Artwork / Icon with their size prop, or a var(--icon-*) token'
							: `use max-width (fluid) and let ${shellName} size the column`;
					ctx.report('fixed-content-width', d.start, `${d.property}: ${d.value} fixes a width inside ${shellName}; ${hint}`);
				}
			}
		}
	}
});
