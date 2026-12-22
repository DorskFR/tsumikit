import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIT = '@dorsk/tsumikit';
const SKIP_DIRS = new Set(['node_modules', '.svelte-kit', 'dist', 'build', '.git', 'coverage']);
const SOURCE = /\.(svelte|css|scss|pcss|postcss|less|html|[cm]?[jt]sx?)$/i;

/** Deprecated kit token -> the steps that replace it, nearest first. */
export const DEPRECATED_TOKENS = new Map([
	['--fs-2xs', ['--fs-xs']],
	['--fs-md', ['--fs-base']],
	['--fs-3xl', ['--fs-2xl']],
	['--fw-medium', ['--fw-semibold']],
	['--sp-1-5', ['--sp-2', '--sp-1']],
	['--sp-5', ['--sp-4', '--sp-6']]
]);

/** @param {string} text */
export function stripComments(text) {
	return text
		.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
		.replace(/(^|\s)\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
}

const DEFINITION = /(?<![\w-])(?:style:)?(--[A-Za-z_][\w-]*)(?=\s*[:=]|\s*\{\s*(?:syntax|inherits|initial-value)\b|['"`]\s*[\],:)}])/g;
const DYNAMIC = /(?<![\w-])(--[A-Za-z_][\w-]*-)(?=\$?\{)/g;
const READ = /(?:var\(|getPropertyValue\(\s*['"`])\s*$/;

/**
 * Adds the custom properties `text` defines: CSS declarations, `@property`, `style:--x`, `<C --x="…">`, object keys
 * and `setProperty('--x', …)`. A name built at runtime (`--row-${i}`) is kept as a prefix.
 * @param {string} text
 * @param {{ names: Set<string>, prefixes: Set<string> }} index
 */
export function collectDefinitions(text, index) {
	if (!text.includes('--')) return;
	const source = stripComments(text);
	for (const m of source.matchAll(DEFINITION)) {
		if (!READ.test(source.slice(Math.max(0, m.index - 40), m.index))) index.names.add(m[1]);
	}
	for (const m of source.matchAll(/setProperty\(\s*['"`](--[\w-]+)['"`]/g)) index.names.add(m[1]);
	for (const m of source.matchAll(DYNAMIC)) {
		if (!READ.test(source.slice(Math.max(0, m.index - 40), m.index))) index.prefixes.add(m[1]);
	}
}

/** @param {string} dir @param {(file: string) => void} cb */
function walk(dir, cb) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.isDirectory()) {
			if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walk(join(dir, entry.name), cb);
		} else if (entry.isFile() && SOURCE.test(entry.name)) cb(join(dir, entry.name));
	}
}

/**
 * The source files of a project: what git tracks or would track, so ignored output is not read. Outside git, every
 * file but the usual output directories.
 * @param {string} root
 * @param {(file: string) => void} cb
 */
function walkProject(root, cb) {
	/** @type {string[]} */
	let listed;
	// A git hook exports these for its own repository and index.
	const { GIT_DIR, GIT_INDEX_FILE, GIT_WORK_TREE, ...env } = process.env;
	try {
		listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, env, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).split('\0');
	} catch {
		listed = [];
	}
	if (!listed.some(Boolean)) return walk(root, cb);
	for (const name of listed) {
		const file = join(root, name);
		if (SOURCE.test(name) && !name.split('/').some((part) => SKIP_DIRS.has(part)) && existsSync(file)) cb(file);
	}
}

/** @typedef {{ known: Set<string>, prefixes: Set<string>, tokens: string[] }} KitTokens */

/** @type {KitTokens | undefined} */
let kit;

/** The kit's custom properties: `tokens` are the public `:root` ones, `known` adds what its components set. */
export function kitTokens() {
	if (kit) return kit;
	const lib = [join(PACKAGE, 'src/lib'), join(PACKAGE, 'dist')].find((d) => existsSync(join(d, 'styles/tokens.css')));
	if (!lib) throw new Error(`no styles/tokens.css in ${PACKAGE}: build the package first`);
	const root = { names: new Set(), prefixes: new Set() };
	collectDefinitions(readFileSync(join(lib, 'styles/tokens.css'), 'utf8'), root);
	const all = { names: new Set(root.names), prefixes: new Set() };
	walk(lib, (file) => collectDefinitions(readFileSync(file, 'utf8'), all));
	kit = { known: all.names, prefixes: all.prefixes, tokens: [...root.names].filter((n) => !DEPRECATED_TOKENS.has(n)) };
	return kit;
}

const CSS_IMPORT = /(?:@import\s+(?:url\(\s*)?|\bimport\s+|\bfrom\s+|\bimport\(\s*)['"]([^'"\n]+)['"]/g;

/** @param {string} spec @param {string} from */
function resolveStyle(spec, from) {
	const clean = spec.replace(/\?.*$/, '');
	if (clean.startsWith('.')) return resolve(dirname(from), clean);
	const [, name, sub] = /^((?:@[^/]+\/)?[^/]+)\/?(.*)$/.exec(clean) ?? [];
	for (let dir = dirname(from); name; dir = dirname(dir)) {
		const pkg = join(dir, 'node_modules', name);
		if (existsSync(join(pkg, 'package.json'))) {
			if (name === KIT) return null;
			const { exports = {}, style } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
			let target = exports[sub ? `./${sub}` : '.'];
			while (target && typeof target === 'object') target = target.style ?? target.default ?? target.import;
			return join(pkg, target ?? (sub || style || 'index.css'));
		}
		if (dir === dirname(dir)) return null;
	}
	return null;
}

/**
 * Every custom property a project defines: in its own sources, and in the stylesheets those import from packages or
 * from outside the project. The kit's own stylesheets are left out: `kitTokens` covers them.
 * @param {string} root
 */
export function projectTokens(root) {
	const index = { names: /** @type {Set<string>} */ (new Set()), prefixes: /** @type {Set<string>} */ (new Set()) };
	/** @type {Set<string>} */
	const seen = new Set();
	/** @param {string} file */
	const read = (file) => {
		const real = realpathSync(file);
		if (seen.has(real)) return;
		seen.add(real);
		const text = readFileSync(real, 'utf8');
		collectDefinitions(text, index);
		for (const [, spec] of text.matchAll(CSS_IMPORT)) {
			if (!/\.(css|scss|pcss|postcss|less)(\?|$)/i.test(spec) && !/\.css$/i.test(file)) continue;
			const target = resolveStyle(spec, real);
			if (target && existsSync(target) && statSync(target).isFile()) read(target);
		}
	};
	walkProject(root, read);
	return index;
}

/** The nearest directory above `file` with a package.json, or `fallback`. @param {string} file @param {string} fallback */
export function projectRoot(file, fallback) {
	for (let dir = dirname(resolve(file)); ; dir = dirname(dir)) {
		if (existsSync(join(dir, 'package.json'))) return dir;
		if (dir === dirname(dir)) return fallback;
	}
}

/** Words other systems use -> the kit's token prefix. @type {ReadonlyArray<readonly [RegExp, string]>} */
const SYNONYMS = [
	[/^--(?:border-)?(?:radius|rounded)-/, '--r-'],
	[/^--(?:space|spacing|gap|size)-/, '--sp-'],
	[/^--(?:font-size|text-size|text|font)-(?=(?:\d?x[sl]|sm|md|base|lg|xl)$)/, '--fs-'],
	[/^--(?:font-weight|weight)-/, '--fw-'],
	[/^--(?:line-height|leading)-/, '--lh-'],
	[/^--(?:duration|transition)-/, '--dur-'],
	[/^--(?:z-index)-/, '--z-'],
	[/^--(?:colou?r)-/, '--'],
	[/^--(?:fg|foreground)\b/, '--text'],
	[/^--(?:background)\b/, '--bg'],
	[/^--(?:error|destructive)\b/, '--danger'],
	[/^--(?:success)\b/, '--ok'],
	[/^--(?:warning)\b/, '--warn'],
	[/^--(?:muted)$/, '--text-muted'],
	[/^--(?:font)-(?:monospace|code)$/, '--font-mono']
];

/** @param {string} a @param {string} b */
function distance(a, b) {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++) {
			next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		row = next;
	}
	return row[b.length];
}

/** The first candidate with the lowest cost. @param {string[]} candidates @param {(token: string) => number} cost */
function closest(candidates, cost) {
	let best = candidates[0];
	let score = Number.POSITIVE_INFINITY;
	for (const token of candidates) {
		const c = cost(token);
		if (c < score) {
			best = token;
			score = c;
		}
	}
	return best;
}

/** Numeric value of a step name: `4`, `0-5` (half), else null. @param {string} step */
function stepNumber(step) {
	const m = /^(\d+)(?:[-_.](\d+))?$/.exec(step);
	return m ? Number(`${m[1]}.${m[2] ?? 0}`) : null;
}

/** The step a t-shirt size names on the numbered spacing scale. @type {Readonly<Record<string, string>>} */
export const NAMED_SPACING = { none: '--sp-0', '3xs': '--sp-0-5', '2xs': '--sp-0-5', xxs: '--sp-0-5', xs: '--sp-1', sm: '--sp-2', small: '--sp-2', md: '--sp-3', medium: '--sp-3', base: '--sp-3', lg: '--sp-4', large: '--sp-4', xl: '--sp-6', '2xl': '--sp-8', xxl: '--sp-8', '3xl': '--sp-10', '4xl': '--sp-12' };

const SIZES = ['micro', '3xs', '2xs', 'xs', 'sm', 'md', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl'];

/**
 * The valid token closest to an unknown name: the same kit scale's nearest step when the family is known, else the
 * closest spelling among the kit's tokens and the project's `own`.
 * @param {string} name
 * @param {Iterable<string>} [own]
 */
export function nearestToken(name, own = []) {
	const tokens = kitTokens().tokens;
	let guess = name.toLowerCase().replace(/_/g, '-');
	for (const [from, to] of SYNONYMS) guess = guess.replace(from, to);
	if (tokens.includes(guess)) return guess;
	const replaced = DEPRECATED_TOKENS.get(guess);
	if (replaced) return replaced[0];

	const family = /^(--(?:sp|fs|fw|lh|r|z|dur|shadow|icon|control|box|chip)-)(.+)$/.exec(guess);
	if (family) {
		const [, prefix, step] = family;
		if (prefix === '--sp-' && NAMED_SPACING[step]) return NAMED_SPACING[step];
		const steps = tokens.filter((t) => t.startsWith(prefix)).map((t) => ({ token: t, step: t.slice(prefix.length) }));
		const wanted = stepNumber(step);
		const rank = (/** @type {string} */ s) => (wanted !== null ? stepNumber(s) : SIZES.includes(step) && SIZES.includes(s) ? SIZES.indexOf(s) : null);
		const at = wanted ?? SIZES.indexOf(step);
		const near = steps
			.flatMap((s) => {
				const r = rank(s.step);
				return r === null ? [] : [{ token: s.token, off: Math.abs(r - at) }];
			})
			.sort((a, b) => a.off - b.off)[0];
		if (near) return near.token;
		if (steps.length) return closest(steps.map((s) => s.token), (t) => distance(guess, t));
	}
	const candidates = [...tokens, ...own].filter((t) => t !== name && !DEPRECATED_TOKENS.has(t));
	const typo = closest(candidates, (t) => distance(guess, t));
	if (distance(guess, typo) <= 2) return typo;
	for (let head = guess; head.includes('-', 2); ) {
		head = head.slice(0, head.lastIndexOf('-'));
		if (tokens.includes(head)) return head;
	}
	const words = guess.slice(2).split('-');
	return closest(candidates, (t) => {
		const parts = t.slice(2).split('-');
		return distance(guess, t) - 2 * words.filter((w) => parts.includes(w)).length - (parts[0] === words[0] ? 2 : 0);
	});
}
