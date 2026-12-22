import { DEPRECATED_TOKENS } from '../tokens.mjs';
import { tokenUses } from './token-uses.mjs';

export default /** @type {import('../context.mjs').LintRule} */ ({
	id: 'no-deprecated-token',
	description: 'var() of a deprecated kit token (--fs-2xs/md/3xl, --fw-medium, --sp-1-5, --sp-5)',
	check(ctx) {
		for (const use of tokenUses(ctx)) {
			const next = DEPRECATED_TOKENS.get(use.name);
			if (!next || ctx.options.tokens?.names.has(use.name)) continue;
			ctx.report('no-deprecated-token', use.line, `${use.name} is deprecated; use ${next.map((t) => `var(${t})`).join(' or ')}`);
		}
	}
});
