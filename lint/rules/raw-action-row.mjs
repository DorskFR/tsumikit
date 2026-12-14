import { TEXT_TAGS, composition, neighbour, rendered, slotted, walkWithPath } from './composition.mjs';

/**
 * @param {ReturnType<typeof composition>} an
 * @param {any[]} nodes
 * @returns {any[]}
 */
function descendants(an, nodes) {
	return nodes.flatMap((n) => [
		n,
		...(n.fragment ? descendants(an, n.type === 'RegularElement' ? rendered(an, n.fragment.nodes) : slotted(an, n)) : [])
	]);
}

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'raw-action-row',
	description: 'buttons or a row of actions written beside or inside a managed header instead of its actions',
	check(ctx) {
		const an = composition(ctx);
		/** @type {Set<number>} */
		const reported = new Set();
		/** @param {any} node @param {string} message */
		const report = (node, message) => {
			if (reported.has(node.start)) return;
			reported.add(node.start);
			ctx.report('raw-action-row', node.start, message);
		};
		walkWithPath(ctx, (node, path) => {
			if (!an.isHeader(node)) return;
			const name = an.label(node);
			const line = ctx.loc(node.start).line;
			const fix = `pass them to ${name} as \`secondary\` actions ({ id, label, onselect | href }) so they overflow into its More menu`;
			if (!an.isShell(node)) {
				for (const inner of descendants(an, slotted(an, node))) {
					if (an.actionKind(inner) === 'button') report(inner, `button written inside ${name}; ${fix}`);
				}
			}
			for (const dir of /** @type {const} */ ([-1, 1])) {
				const next = neighbour(path, dir);
				if (!next) continue;
				for (const candidate of rendered(an, [next])) {
					if (an.isHeader(candidate) || an.isShell(candidate)) continue;
					const kind = an.actionKind(candidate);
					if (kind === 'button') {
						report(candidate, `button beside ${name} (line ${line}); ${fix}`);
						continue;
					}
					if (kind || !candidate.fragment) continue;
					if (candidate.type === 'RegularElement' && TEXT_TAGS.has(candidate.name)) continue;
					const kinds = rendered(an, candidate.fragment.nodes).map((n) => an.actionKind(n)).filter(Boolean);
					if (kinds.includes('button') || kinds.length >= 2) {
						report(candidate, `row of ${kinds.length} actions beside ${name} (line ${line}); ${fix}`);
					}
				}
			}
		});
	}
});
