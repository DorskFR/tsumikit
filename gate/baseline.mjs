import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export const BASELINE_VERSION = 1;

/**
 * @typedef {import('./check.mjs').Finding} Finding
 * @typedef {{ kind: string, id: string, max?: number, min?: number }} ConstraintRecord
 * @typedef {{
 *   lintRules: string[] | null,
 *   lintPaths: string[],
 *   pages: string[],
 *   widths: string,
 *   stress: string[],
 *   failOn: string[],
 *   constraints: ConstraintRecord[],
 *   contrastExceptions: string[],
 *   requireContrastCoverage: number | null,
 *   tokens: string | false,
 * }} Scope
 * @typedef {{ key: string, stage: string, rule: string, where: string, count: number, measure?: number }} Entry
 * @typedef {{ version: number, scope: Scope, findings: Entry[] }} Baseline
 * @typedef {{ key: string, stage: string, rule: string, where: string, was: string, now: string }} Change
 * @typedef {{ new: Entry[], worse: Change[], improved: Change[], fixed: Entry[], dropped: string[] }} Comparison
 */

/** @param {string} s */
const norm = (s) => s.replace(/\d+(?:\.\d+)?/g, '#');

/** @param {string} subject */
function contrastDeficit(subject) {
	const m = /([\d.]+):1, needs ([\d.]+):1/.exec(subject);
	return m ? Math.max(0, Number(m[2]) - Number(m[1])) : undefined;
}

/** @param {Finding} f */
export function where(f) {
	if (f.file) return f.file;
	return [f.page, f.path ?? f.element, f.viewport && f.page && f.viewport !== f.page.split('/')[0] ? `[${f.viewport}]` : '']
		.filter(Boolean)
		.join(' ');
}

/** @param {Finding} f @returns {{ key: string, measure?: number }} */
export function fingerprint(f) {
	if (f.stage === 'lint') return { key: ['lint', f.rule, f.file, f.message].join('|') };
	if (f.stage === 'tokens') return { key: ['tokens', f.rule, f.value ?? f.message].join('|'), measure: f.measure };
	const measure = f.measure ?? f.measured ?? (f.margin !== undefined ? Math.abs(f.margin) : contrastDeficit(f.message));
	return {
		key: [f.stage, f.page, f.rule, f.path ?? f.element, f.condition ?? '', f.role ?? '', norm(f.message)].join('|'),
		measure
	};
}

/** @param {string} rule */
const tolerance = (rule) => (rule === 'contrast' ? 0.05 : 0.5);

/**
 * Groups findings by fingerprint: how many share it and the worst measure.
 * @param {Finding[]} findings
 * @returns {Entry[]}
 */
export function aggregate(findings) {
	/** @type {Map<string, Entry>} */
	const byKey = new Map();
	for (const f of findings) {
		const { key, measure } = fingerprint(f);
		const e = byKey.get(key);
		if (!e) {
			byKey.set(key, { key, stage: f.stage, rule: f.rule, where: where(f), count: 1, ...(measure !== undefined ? { measure: round(measure) } : {}) });
			continue;
		}
		if (f.stage === 'tokens' && measure !== undefined) e.measure = round((e.measure ?? 0) + measure);
		else e.count++;
		if (f.stage !== 'tokens' && measure !== undefined) e.measure = round(Math.max(e.measure ?? measure, measure));
	}
	return [...byKey.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** @param {number} n */
const round = (n) => Math.round(n * 100) / 100;

/** @param {Entry} e */
const describe = (e) => `${e.count > 1 ? `${e.count}× ` : ''}${e.measure !== undefined ? `${e.measure}` : ''}`.trim() || '1';

/** @param {string} spec */
export function parseWidths(spec) {
	/** @type {Set<number>} */
	const out = new Set();
	for (const part of spec.split(',').map((s) => s.trim()).filter(Boolean)) {
		const m = /^(\d+)(?:\.\.(\d+)(?::(\d+))?)?$/.exec(part);
		if (!m) return null;
		const a = Number(m[1]);
		const b = m[2] ? Number(m[2]) : a;
		const step = m[3] ? Number(m[3]) : 1;
		for (let w = a; w <= b; w += step) out.add(w);
		out.add(b);
	}
	return out;
}

/** @param {string[]} pages */
function summarizePages(pages) {
	const shown = pages.slice(0, 5).join(', ');
	return pages.length > 5 ? `${shown} and ${pages.length - 5} more` : shown;
}

/**
 * What the current run checks less than the baseline recorded.
 * @param {Scope} old
 * @param {Scope} cur
 * @returns {string[]}
 */
export function scopeDrops(old, cur) {
	/** @type {string[]} */
	const drops = [];
	if (old.lintRules) {
		const missing = old.lintRules.filter((r) => !cur.lintRules?.includes(r));
		if (missing.length) drops.push(`lint rule${missing.length > 1 ? 's' : ''} no longer run: ${missing.join(', ')}`);
	}
	const paths = old.lintPaths.filter((p) => !cur.lintPaths.includes(p));
	if (paths.length) drops.push(`lint paths no longer linted: ${paths.join(', ')}`);
	const curPages = new Set(cur.pages);
	const pages = old.pages.filter((p) => !curPages.has(p));
	if (pages.length) drops.push(`${pages.length} page${pages.length > 1 ? 's' : ''} no longer rendered: ${summarizePages(pages)}`);
	if (old.widths !== cur.widths) {
		const a = parseWidths(old.widths);
		const b = parseWidths(cur.widths);
		const lost = a && b ? [...a].filter((w) => !b.has(w)) : null;
		if (!lost || lost.length) drops.push(`desktop widths ${old.widths} narrowed to ${cur.widths}`);
	}
	const stress = old.stress.filter((s) => !cur.stress.includes(s));
	if (stress.length) drops.push(`stress no longer applied: ${stress.join(', ')}`);
	if (cur.failOn.length && (!old.failOn.length || old.failOn.some((r) => !cur.failOn.includes(r)))) {
		drops.push(`--fail-on narrowed from ${old.failOn.length ? old.failOn.join(',') : 'every rule'} to ${cur.failOn.join(',')}`);
	}
	for (const c of old.constraints) {
		const now = cur.constraints.find((d) => d.kind === c.kind && d.id === c.id);
		if (!now) drops.push(`constraint ${c.kind} ${c.id} removed or changed`);
		else if (c.max !== undefined && (now.max === undefined || now.max > c.max)) drops.push(`constraint ${c.kind} ${c.id}: max raised from ${c.max} to ${now.max ?? 'none'}`);
		else if (c.min !== undefined && (now.min === undefined || now.min < c.min)) drops.push(`constraint ${c.kind} ${c.id}: min lowered from ${c.min} to ${now.min ?? 'none'}`);
	}
	const exceptions = cur.contrastExceptions.filter((s) => !old.contrastExceptions.includes(s));
	if (exceptions.length) drops.push(`contrast exceptions added: ${exceptions.join(', ')}`);
	if ((cur.requireContrastCoverage ?? 0) < (old.requireContrastCoverage ?? 0)) {
		drops.push(`required contrast coverage lowered from ${old.requireContrastCoverage}% to ${cur.requireContrastCoverage ?? 0}%`);
	}
	if (old.tokens !== false && cur.tokens !== old.tokens) drops.push(`tokens no longer checked against ${old.tokens}`);
	return drops;
}

/**
 * @param {Entry | undefined} b the recorded entry
 * @param {Entry} e the current one
 * @returns {'new' | 'worse' | 'improved' | 'known'}
 */
export function judge(b, e) {
	if (!b) return 'new';
	const tol = tolerance(e.rule);
	const measured = e.measure !== undefined && b.measure !== undefined;
	if (e.count > b.count || (measured && /** @type {number} */ (e.measure) > /** @type {number} */ (b.measure) + tol)) return 'worse';
	if (e.count < b.count || (measured && /** @type {number} */ (e.measure) < /** @type {number} */ (b.measure) - tol)) return 'improved';
	return 'known';
}

/**
 * @param {Baseline} baseline
 * @param {Entry[]} current
 * @param {Scope} scope
 * @returns {Comparison}
 */
export function compare(baseline, current, scope) {
	const old = new Map(baseline.findings.map((e) => [e.key, e]));
	const now = new Set(current.map((e) => e.key));
	/** @type {Comparison} */
	const c = { new: [], worse: [], improved: [], fixed: [], dropped: scopeDrops(baseline.scope, scope) };
	for (const e of current) {
		const b = old.get(e.key);
		if (!b) {
			c.new.push(e);
			continue;
		}
		const v = judge(b, e);
		const change = { key: e.key, stage: e.stage, rule: e.rule, where: e.where, was: describe(b), now: describe(e) };
		if (v === 'worse') c.worse.push(change);
		else if (v === 'improved') c.improved.push(change);
	}
	for (const b of baseline.findings) if (!now.has(b.key)) c.fixed.push(b);
	return c;
}

/**
 * Entries and scope a newer baseline file adds over an older one: what a push may not do.
 * @param {Baseline | null} old
 * @param {Baseline} next
 * @returns {string[]}
 */
export function growth(old, next) {
	if (!old) return [];
	const known = new Map(old.findings.map((e) => [e.key, e]));
	/** @type {string[]} */
	const out = [];
	for (const e of next.findings) {
		const b = known.get(e.key);
		if (!b) out.push(`added: ${e.rule} ${e.where}`);
		else if (e.count > b.count || (e.measure !== undefined && (b.measure === undefined || e.measure > b.measure))) {
			out.push(`grown: ${e.rule} ${e.where} (${describe(b)} → ${describe(e)})`);
		}
	}
	for (const d of scopeDrops(old.scope, next.scope)) out.push(`checks less: ${d}`);
	return out;
}

/** @param {unknown} json @param {string} label @returns {Baseline} */
export function parseBaseline(json, label) {
	const b = /** @type {Baseline} */ (json);
	if (!b || typeof b !== 'object' || !Array.isArray(b.findings) || !b.scope) throw new Error(`${label} is not a tsumikit-check baseline`);
	if (b.version !== BASELINE_VERSION) throw new Error(`${label} has version ${b.version}; this tsumikit-check reads ${BASELINE_VERSION}`);
	return b;
}

/** @param {string} file @returns {Baseline | null} */
export function readBaseline(file) {
	if (!existsSync(file)) return null;
	let json;
	try {
		json = JSON.parse(readFileSync(file, 'utf8'));
	} catch (e) {
		throw new Error(`cannot read baseline ${file}: ${/** @type {Error} */ (e).message}`);
	}
	return parseBaseline(json, file);
}

/** @param {string} file @param {Baseline} baseline */
export function writeBaseline(file, baseline) {
	const tmp = `${file}.tmp`;
	writeFileSync(tmp, `${JSON.stringify(baseline, null, '\t')}\n`);
	renameSync(tmp, file);
}
