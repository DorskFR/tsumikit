import { kitTokens, nearestToken } from '../tokens.mjs';
import { tokenUses } from './token-uses.mjs';

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'no-unknown-token',
	description: 'var(--x) without a fallback that neither the kit nor the project defines',
	check(ctx) {
		const project = ctx.options.tokens;
		if (!project) return;
		const kit = kitTokens();
		const prefixes = [...project.prefixes, ...kit.prefixes];
		for (const use of tokenUses(ctx)) {
			if (use.fallback || kit.known.has(use.name) || project.names.has(use.name)) continue;
			if (prefixes.some((p) => use.name.startsWith(p))) continue;
			ctx.report('no-unknown-token', use.line, `${use.name} is not defined, so the declaration is dropped; the nearest token is var(${nearestToken(use.name, project.names)})`);
		}
	}
});
