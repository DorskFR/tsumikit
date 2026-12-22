import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

/**
 * @typedef {import('./context.mjs').Finding} Finding
 * @typedef {Record<string, Record<string, number>>} Counts file -> rule -> number of findings
 * @typedef {{ version: 1, findings: Counts }} LintBaseline
 */

/** @param {string} path @returns {Counts} */
export function readLintBaseline(path) {
	let raw;
	try {
		raw = JSON.parse(readFileSync(path, 'utf8'));
	} catch (e) {
		throw new Error(`cannot read baseline ${path}: ${/** @type {Error} */ (e).message}`);
	}
	const valid = raw?.version === 1 && raw.findings && typeof raw.findings === 'object'
		&& Object.values(raw.findings).every((rules) => rules && typeof rules === 'object' && Object.values(rules).every((n) => Number.isInteger(n) && /** @type {number} */ (n) > 0));
	if (!valid) throw new Error(`${path} is not a tsumikit-lint baseline`);
	return raw.findings;
}

/** @param {string} path @param {Counts} counts */
export function writeLintBaseline(path, counts) {
	/** @type {Counts} */
	const sorted = {};
	for (const file of Object.keys(counts).sort()) {
		const rules = Object.entries(counts[file]).filter(([, n]) => n > 0).sort(([a], [b]) => (a < b ? -1 : 1));
		if (rules.length) sorted[file] = Object.fromEntries(rules);
	}
	writeFileSync(path, `${JSON.stringify({ version: 1, findings: sorted }, null, '\t')}\n`);
}

/** A linted path as the baseline names it: relative to the baseline file. @param {string} path @param {string} cwd @param {string} file */
const nameIn = (path, cwd, file) => relative(dirname(resolve(cwd, path)), resolve(cwd, file)).split(sep).join('/');

/**
 * Findings counted per file and rule. A file that does not parse is never recorded: its other findings are unknown.
 * @param {Finding[]} findings @param {string} path @param {string} cwd
 */
export function countFindings(findings, path, cwd) {
	/** @type {Counts} */
	const counts = {};
	for (const f of findings) {
		if (f.rule === 'parse-error') continue;
		const rules = (counts[nameIn(path, cwd, f.file)] ??= {});
		rules[f.rule] = (rules[f.rule] ?? 0) + 1;
	}
	return counts;
}

/**
 * Holds a run against its baseline. A file with more findings of a rule than recorded reports all of them, since
 * counts cannot tell which is new. `stale` lists entries recorded higher than what is left, and `next` is the
 * baseline with those lowered; entries for files or rules this run did not check are kept as they are.
 * @param {Counts} recorded
 * @param {{ findings: Finding[], linted: string[], rules: string[] }} run
 * @param {string} path @param {string} [cwd]
 */
export function applyLintBaseline(recorded, { findings, linted, rules }, path, cwd = process.cwd()) {
	const counts = countFindings(findings, path, cwd);
	const broken = new Set(findings.filter((f) => f.rule === 'parse-error').map((f) => nameIn(path, cwd, f.file)));
	const checked = new Set(linted.map((f) => nameIn(path, cwd, f)));
	const allowed = (/** @type {string} */ file, /** @type {string} */ rule) => recorded[file]?.[rule] ?? 0;
	/** @type {{ file: string, rule: string, recorded: number, left: number }[]} */
	const stale = [];
	/** @type {Counts} */
	const next = {};
	for (const [file, entries] of Object.entries(recorded)) {
		next[file] = { ...entries };
		const gone = !existsSync(resolve(dirname(resolve(cwd, path)), file));
		if (broken.has(file) || (!gone && !checked.has(file))) continue;
		for (const [rule, n] of Object.entries(entries)) {
			if (!gone && !rules.includes(rule)) continue;
			const left = gone ? 0 : (counts[file]?.[rule] ?? 0);
			if (left >= n) continue;
			stale.push({ file, rule, recorded: n, left });
			next[file][rule] = left;
		}
	}
	const fresh = findings.filter((f) => {
		const file = nameIn(path, cwd, f.file);
		return f.rule === 'parse-error' || counts[file][f.rule] > allowed(file, f.rule);
	});
	return { findings: fresh, known: findings.length - fresh.length, stale, next };
}
