import { composition, staticActions, walkWithPath } from './composition.mjs';

/** @typedef {import('./composition.mjs').StaticAction} StaticAction */

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'duplicate-action-id',
	description: 'two static actions with the same id and target in one managed header',
	check(ctx) {
		const an = composition(ctx);
		walkWithPath(ctx, (node) => {
			if (!an.isHeader(node)) return;
			/** @type {StaticAction[][]} */
			let combos = [[]];
			for (const attr of node.attributes) {
				if (attr.type !== 'Attribute' || !an.cfg.actionProps.includes(attr.name)) continue;
				const tag = Array.isArray(attr.value) ? (attr.value.length === 1 ? attr.value[0] : null) : attr.value;
				if (!tag || tag === true || tag.type !== 'ExpressionTag') continue;
				const alts = staticActions(an, tag.expression) ?? [[]];
				combos = combos.flatMap((c) => alts.map((a) => [...c, ...a])).slice(0, 64);
			}
			/** @type {Set<number>} */
			const reported = new Set();
			for (const actions of combos) {
				/** @type {Map<string, StaticAction>} */
				const seen = new Map();
				for (const action of actions) {
					const key = `${action.id}\0${action.target}`;
					const first = seen.get(key);
					if (!first) {
						seen.set(key, action);
						continue;
					}
					if (reported.has(action.start)) continue;
					reported.add(action.start);
					const target = action.target ? ` for target "${action.target}"` : '';
					ctx.report(
						'duplicate-action-id',
						action.start,
						`action id "${action.id}"${target} repeats the one at line ${ctx.loc(first.start).line} in ${an.label(node)}; ids are unique per target: merge them, rename one, or set its own \`target\``
					);
				}
			}
		});
	}
});
