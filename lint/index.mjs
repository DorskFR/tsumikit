import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { COMPOSITION_RULES, createContext } from './context.mjs';
import breakpoints from './rules/breakpoints.mjs';
import duplicateActionId from './rules/duplicate-action-id.mjs';
import fixedContentWidth from './rules/fixed-content-width.mjs';
import imgAlt from './rules/img-alt.mjs';
import motion from './rules/motion.mjs';
import layoutGap from './rules/layout-gap.mjs';
import noDeprecatedToken from './rules/no-deprecated-token.mjs';
import noRawColor from './rules/no-raw-color.mjs';
import noRawControl from './rules/no-raw-control.mjs';
import noRawFont from './rules/no-raw-font.mjs';
import noUnknownToken from './rules/no-unknown-token.mjs';
import onePrimary from './rules/one-primary.mjs';
import pageInset from './rules/page-inset.mjs';
import rawActionRow from './rules/raw-action-row.mjs';
import spacingScale from './rules/spacing-scale.mjs';
import { projectRoot, projectTokens } from './tokens.mjs';

/**
 * @typedef {import('./context.mjs').Finding} Finding
 * @typedef {import('./context.mjs').LintRule} LintRule
 * @typedef {import('./context.mjs').LintOptions} LintOptions
 */

export { BREAKPOINTS, isAllowedBreakpointWidth } from './breakpoints.mjs';
export { COMPOSITION_RULES } from './context.mjs';
export { DEFAULT_COMPOSITION, resolveComposition } from './rules/composition.mjs';

/** @type {LintRule[]} */
export const RULES = [
	noRawColor,
	noUnknownToken,
	noDeprecatedToken,
	spacingScale,
	layoutGap,
	noRawControl,
	onePrimary,
	noRawFont,
	breakpoints,
	motion,
	imgAlt,
	rawActionRow,
	duplicateActionId,
	pageInset,
	fixedContentWidth
];

export const RULE_IDS = RULES.map((r) => r.id);

const SKIP_DIRS = new Set(['node_modules', '.svelte-kit', 'dist', 'build', '.git', 'coverage']);

/** @param {{ only?: string[], disable?: string[] }} [options] */
export function selectRules({ only = [], disable = [] } = {}) {
	const unknown = [...only, ...disable].filter((id) => !RULE_IDS.includes(id));
	if (unknown.length) throw new Error(`unknown rule(s): ${unknown.join(', ')}`);
	const locked = disable.filter((id) => COMPOSITION_RULES.has(id));
	if (locked.length) {
		throw new Error(
			`composition rules cannot be disabled (${locked.join(', ')}); except one line with tsumikit-lint-ignore <rule> -- <reason>`
		);
	}
	return RULES.filter((r) => (only.length ? only.includes(r.id) : true) && !disable.includes(r.id));
}

/**
 * Lints one source string; returns `{ findings, error }`.
 * @param {string} file
 * @param {string} source
 * @param {LintRule[]} [rules]
 * @param {LintOptions} [options]
 */
export function lintSource(file, source, rules = RULES, options = {}) {
	let ctx;
	try {
		ctx = createContext(file, source, options);
	} catch (err) {
		const e = /** @type {import('svelte/compiler').CompileError} */ (err);
		return {
			findings: [{ file, line: e.start?.line ?? 1, column: e.start?.column ?? 1, rule: 'parse-error', severity: /** @type {const} */ ('error'), message: e.message }],
			error: e
		};
	}
	for (const rule of rules) rule.check(ctx);
	ctx.findings.sort((a, b) => a.line - b.line || a.column - b.column);
	return { findings: ctx.findings, error: null };
}

/** @param {string[]} paths */
export async function collectFiles(paths) {
	/** @type {string[]} */
	const files = [];
	/** @param {string} path */
	const visit = async (path) => {
		const info = await stat(path);
		if (info.isDirectory()) {
			for (const entry of await readdir(path, { withFileTypes: true })) {
				if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
				await visit(join(path, entry.name));
			}
		} else if (/\.(svelte|css)$/i.test(path)) files.push(path);
	};
	for (const p of paths) await visit(p);
	return files.sort();
}

/**
 * @typedef {{ files: string[], disable: string[], reason: string }} Override
 */

/** @param {string} glob */
function globRegExp(glob) {
	const parts = glob.split('/');
	const body = parts
		.map((part, i) => {
			const last = i === parts.length - 1;
			if (part === '**') return last ? '.*' : '(?:[^/]+/)*';
			const re = part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]');
			return last ? re : `${re}/`;
		})
		.join('');
	return new RegExp(`^${body}$`);
}

/**
 * Validates the "overrides" of a lint config: each names files (paths or globs relative to the config file), the
 * rules they skip and why. Composition rules are never skipped per file.
 * @param {unknown} raw
 * @param {string} where
 * @returns {Override[]}
 */
export function resolveOverrides(raw, where = 'config') {
	if (raw === undefined) return [];
	if (!Array.isArray(raw)) throw new Error(`${where}: "overrides" must be a list`);
	return raw.map((o, i) => {
		const at = `${where}: overrides[${i}]`;
		if (!o || typeof o !== 'object') throw new Error(`${at} must be an object`);
		const extra = Object.keys(o).filter((k) => !['files', 'disable', 'reason'].includes(k));
		if (extra.length) throw new Error(`${at}: unknown key${extra.length > 1 ? 's' : ''} ${extra.join(', ')}`);
		if (!Array.isArray(o.files) || !o.files.length || o.files.some((/** @type {unknown} */ f) => typeof f !== 'string' || !f)) {
			throw new Error(`${at}: "files" must list paths or globs`);
		}
		if (!Array.isArray(o.disable) || !o.disable.length) throw new Error(`${at}: "disable" must list rule ids`);
		const unknown = o.disable.filter((/** @type {string} */ id) => !RULE_IDS.includes(id));
		if (unknown.length) throw new Error(`${at}: unknown rule${unknown.length > 1 ? 's' : ''} ${unknown.join(', ')}`);
		const locked = o.disable.filter((/** @type {string} */ id) => COMPOSITION_RULES.has(id));
		if (locked.length) throw new Error(`${at}: composition rules cannot be disabled per file (${locked.join(', ')})`);
		if (typeof o.reason !== 'string' || !o.reason.trim()) throw new Error(`${at}: "reason" is required`);
		return { files: [...o.files], disable: [...o.disable], reason: o.reason.trim() };
	});
}

/**
 * The rules an override list skips for one file.
 * @param {Override[]} overrides
 * @param {string} file path relative to the config's directory, with forward slashes
 */
export function disabledFor(overrides, file) {
	/** @type {Set<string>} */
	const off = new Set();
	for (const o of overrides) {
		if (o.files.some((g) => globRegExp(g.replace(/^\.\//, '')).test(file))) for (const id of o.disable) off.add(id);
	}
	return off;
}

/**
 * @param {string[]} paths
 * @param {{ rules?: LintRule[], cwd?: string, overrides?: Override[], base?: string } & LintOptions} [options]
 */
export async function lintPaths(paths, { rules = RULES, cwd = process.cwd(), overrides = [], base = cwd, ...options } = {}) {
	const files = await collectFiles(paths);
	/** @type {Finding[]} */
	const findings = [];
	/** @type {{ file: string, rules: string[] }[]} */
	const exempt = [];
	/** @type {Map<string, ReturnType<typeof projectTokens>>} */
	const projects = new Map();
	const needsTokens = rules.some((r) => r === noUnknownToken || r === noDeprecatedToken);
	/** @param {string} file */
	const tokensOf = (file) => {
		const root = projectRoot(resolve(cwd, file), cwd);
		let tokens = projects.get(root);
		if (!tokens) projects.set(root, (tokens = projectTokens(root)));
		return tokens;
	};
	for (const file of files) {
		const source = await readFile(file, 'utf8');
		const off = overrides.length ? disabledFor(overrides, relative(base, resolve(cwd, file)).split(sep).join('/')) : new Set();
		const own = off.size ? rules.filter((r) => !off.has(r.id)) : rules;
		const skipped = rules.filter((r) => off.has(r.id)).map((r) => r.id);
		if (skipped.length) exempt.push({ file: relative(cwd, file) || file, rules: skipped });
		const result = lintSource(relative(cwd, file) || file, source, own, needsTokens ? { tokens: tokensOf(file), ...options } : options);
		findings.push(...result.findings);
	}
	return { files: files.length, linted: files, findings, exempt };
}
