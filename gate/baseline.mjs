import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export const BASELINE_VERSION = 2;
const READS = [1, 2];

/**
 * @typedef {import('./check.mjs').Finding} Finding
 * @typedef {{ kind: string, id: string, kit?: boolean, max?: number, min?: number }} ConstraintRecord
 * @typedef {{
 *   lintRules: string[] | null,
 *   lintPaths: string[],
 *   lintExempt?: string[],
 *   pages: string[],
 *   widths: string,
 *   entryWidths?: Record<string, string>,
 *   stress: string[],
 *   failOn: string[],
 *   constraints: ConstraintRecord[],
 *   contrastExceptions: string[],
 *   exceptionPages?: Record<string, string[]>,
 *   requireContrastCoverage: number | null,
 *   tokens: string | false,
 *   skipped?: Record<string, number>,
 *   maxSkippedShare?: number,
 * }} Scope
 * @typedef {{ key: string, legacy?: string, stage: string, rule: string, where: string, count: number, measure?: number }} Entry
 * @typedef {{ version: number, scope: Scope, findings: Entry[] }} Baseline
 * @typedef {{ key: string, stage: string, rule: string, where: string, was: string, now: string }} Change
 * @typedef {{ new: Entry[], worse: Change[], improved: Change[], fixed: Entry[], dropped: string[], allowances: string[], legacy: boolean }} Comparison
 */

/** Kit default constraints of earlier releases, recorded before records said which were the kit's. */
const FORMER_KIT_DEFAULTS = new Set(['action-rows {"name":"page actions","scope":"main, [data-tsu=PageShell], dialog"}']);

/** @param {ConstraintRecord} c */
function nameOf(c) {
	try {
		return JSON.parse(c.id).name;
	} catch {
		return undefined;
	}
}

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

/**
 * A layout finding is known by cssdiff's anchor (nearest id, then tag, classes without framework hashes and role) and
 * fingerprint (the subject without hashes or numbers), so a rebuilt scoped class or a sibling added above keeps it
 * known. `legacy` is the key version 1 baselines used: the element path and the subject without its numbers.
 * @param {Finding} f
 * @returns {{ key: string, legacy?: string, measure?: number }}
 */
export function fingerprint(f) {
	if (f.stage === 'lint') return { key: ['lint', f.rule, f.file, f.message].join('|') };
	if (f.stage === 'tokens') return { key: ['tokens', f.rule, f.value ?? f.message].join('|'), measure: f.measure };
	const measure = f.measure ?? f.measured ?? (f.margin !== undefined ? Math.abs(f.margin) : contrastDeficit(f.message));
	const tail = [f.condition ?? '', f.role ?? ''];
	const key = [f.stage, f.page, f.rule, f.anchor ?? f.path ?? f.element, ...tail, f.fingerprint ?? norm(f.message)].join('|');
	const legacy = [f.stage, f.page, f.rule, f.path ?? f.element, ...tail, norm(f.message)].join('|');
	return { key, ...(legacy !== key ? { legacy } : {}), measure };
}

/**
 * Finds the recorded entry for a current one: by key, else by the key a version 1 baseline used.
 * @param {Entry[]} recorded
 */
export function matcher(recorded) {
	/** @type {Map<string, Entry>} */
	const index = new Map();
	for (const e of recorded) {
		index.set(e.key, e);
		if (e.legacy && !index.has(e.legacy)) index.set(e.legacy, e);
	}
	return (/** @type {Entry} */ e) => index.get(e.key) ?? (e.legacy ? index.get(e.legacy) : undefined);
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
		const { key, legacy, measure } = fingerprint(f);
		const e = byKey.get(key);
		if (!e) {
			byKey.set(key, {
				key,
				...(legacy ? { legacy } : {}),
				stage: f.stage,
				rule: f.rule,
				where: where(f),
				count: 1,
				...(measure !== undefined ? { measure: round(measure) } : {})
			});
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

/** What cssdiff --device mobile checks when an entry sets no phone widths: 390x844 and 844x390. */
export const PHONE_WIDTHS = 'device';
const PHONE_DEVICE_WIDTHS = '390,844';

/**
 * The widths a page of `key` (`<viewport>/<entry id>`) is checked at under `scope`.
 * @param {Scope} scope
 * @param {string} key
 */
function entryWidthsOf(scope, key) {
	const own = scope.entryWidths?.[key];
	if (own) return own;
	return key.startsWith('phone/') ? PHONE_WIDTHS : scope.widths;
}

/** @param {string} spec */
const widthSet = (spec) => parseWidths(spec === PHONE_WIDTHS ? PHONE_DEVICE_WIDTHS : spec);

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
	const exempt = (cur.lintExempt ?? []).filter((e) => !(old.lintExempt ?? []).includes(e));
	if (exempt.length) drops.push(`lint rules newly skipped for whole files: ${exempt.join(', ')}`);
	const curPages = new Set(cur.pages);
	const pages = old.pages.filter((p) => !curPages.has(p));
	if (pages.length) drops.push(`${pages.length} page${pages.length > 1 ? 's' : ''} no longer rendered: ${summarizePages(pages)}`);
	if (old.widths !== cur.widths) {
		const a = parseWidths(old.widths);
		const b = parseWidths(cur.widths);
		const lost = a && b ? [...a].filter((w) => !b.has(w)) : null;
		if (!lost || lost.length) drops.push(`desktop widths ${old.widths} narrowed to ${cur.widths}`);
	}
	const entryKeys = new Set([...Object.keys(old.entryWidths ?? {}), ...Object.keys(cur.entryWidths ?? {})]);
	const rendered = new Set(cur.pages.map((p) => p.replace(/\.[^./]+\.html$/, '')));
	for (const key of [...entryKeys].sort()) {
		if (!rendered.has(key)) continue;
		const was = entryWidthsOf(old, key);
		const now = entryWidthsOf(cur, key);
		if (was === now) continue;
		const a = widthSet(was);
		const b = widthSet(now);
		const lost = a && b ? [...a].filter((w) => !b.has(w)) : null;
		if (!lost || lost.length) drops.push(`${key} widths ${was} narrowed to ${now}`);
	}
	const stress = old.stress.filter((s) => !cur.stress.includes(s));
	if (stress.length) drops.push(`stress no longer applied: ${stress.join(', ')}`);
	if (cur.failOn.length && (!old.failOn.length || old.failOn.some((r) => !cur.failOn.includes(r)))) {
		drops.push(`--fail-on narrowed from ${old.failOn.length ? old.failOn.join(',') : 'every rule'} to ${cur.failOn.join(',')}`);
	}
	for (const c of old.constraints) {
		const now = cur.constraints.find((d) => d.kind === c.kind && d.id === c.id);
		if (!now && (c.kit || FORMER_KIT_DEFAULTS.has(`${c.kind} ${c.id}`)) && cur.constraints.some((d) => d.kit && d.kind === c.kind && nameOf(d) === nameOf(c))) continue;
		if (now?.kit && c.kit) continue;
		if (!now) drops.push(`constraint ${c.kind} ${c.id} removed or changed`);
		else if (c.max !== undefined && (now.max === undefined || now.max > c.max)) drops.push(`constraint ${c.kind} ${c.id}: max raised from ${c.max} to ${now.max ?? 'none'}`);
		else if (c.min !== undefined && (now.min === undefined || now.min < c.min)) drops.push(`constraint ${c.kind} ${c.id}: min lowered from ${c.min} to ${now.min ?? 'none'}`);
	}
	const added = cur.contrastExceptions.filter((s) => !old.contrastExceptions.includes(s));
	const wider = widerExceptions(old, cur);
	if (!wider) {
		if (added.length) drops.push(`contrast exceptions added: ${added.join(', ')}`);
	} else {
		for (const [selector, pages] of wider) {
			drops.push(`contrast exception ${selector} ${added.includes(selector) ? 'added' : 'newly applies'} on ${pages.length} recorded page${pages.length > 1 ? 's' : ''}: ${summarizePages(pages)}`);
		}
	}
	if ((cur.requireContrastCoverage ?? 0) < (old.requireContrastCoverage ?? 0)) {
		drops.push(`required contrast coverage lowered from ${old.requireContrastCoverage}% to ${cur.requireContrastCoverage ?? 0}%`);
	}
	if (old.tokens !== false && cur.tokens !== old.tokens) drops.push(`tokens no longer checked against ${old.tokens}`);
	if (old.skipped && cur.skipped) {
		const before = old.skipped;
		const recorded = new Set(old.pages);
		const more = Object.entries(cur.skipped).filter(([page, n]) => recorded.has(page) && n > (before[page] ?? 0));
		if (more.length) {
			const shown = more.slice(0, 5).map(([page, n]) => `${page} ${before[page] ?? 0} → ${n}`);
			drops.push(`more text blocks skipped by cssdiff (not checked) on ${more.length} page${more.length > 1 ? 's' : ''}: ${shown.join(', ')}${more.length > 5 ? ` and ${more.length - 5} more` : ''}`);
		}
	}
	if (old.maxSkippedShare !== undefined && (cur.maxSkippedShare ?? Infinity) > old.maxSkippedShare) {
		drops.push(`allowed share of skipped text blocks raised from ${old.maxSkippedShare}% to ${cur.maxSkippedShare}%`);
	}
	return drops;
}

/**
 * Each contrast exception that excuses text on a page the baseline recorded where it excused none, with those pages;
 * null when the run reported no contrast coverage, so any added exception is judged as checking less. A file without
 * the per-page record is compared on added exceptions only.
 * @param {Scope} old
 * @param {Scope} cur
 * @returns {Map<string, string[]> | null}
 */
function widerExceptions(old, cur) {
	if (!cur.exceptionPages) return null;
	const known = old.exceptionPages;
	/** @type {Map<string, string[]>} */
	const out = new Map();
	for (const page of old.pages) {
		const was = known?.[page] ?? [];
		for (const s of cur.exceptionPages[page] ?? []) {
			if (!known && old.contrastExceptions.includes(s)) continue;
			if (!was.includes(s)) out.set(s, [...(out.get(s) ?? []), page]);
		}
	}
	return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * Allowances the current run adds that check nothing recorded less: contrast exceptions that apply only to pages the
 * baseline never recorded.
 * @param {Scope} old
 * @param {Scope} cur
 * @returns {string[]}
 */
export function scopeAllowances(old, cur) {
	const wider = widerExceptions(old, cur);
	if (!wider) return [];
	const fresh = cur.contrastExceptions.filter((s) => !old.contrastExceptions.includes(s) && !wider.has(s));
	if (!fresh.length) return [];
	return [`${fresh.length} contrast exception${fresh.length > 1 ? 's apply' : ' applies'} only to newly covered pages: ${fresh.join(', ')}`];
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
	const find = matcher(baseline.findings);
	/** @type {Set<Entry>} */
	const seen = new Set();
	/** @type {Comparison} */
	const c = { new: [], worse: [], improved: [], fixed: [], dropped: scopeDrops(baseline.scope, scope), allowances: scopeAllowances(baseline.scope, scope), legacy: baseline.version < BASELINE_VERSION };
	for (const e of current) {
		const b = find(e);
		if (!b) {
			c.new.push(e);
			continue;
		}
		seen.add(b);
		const v = judge(b, e);
		const change = { key: e.key, stage: e.stage, rule: e.rule, where: e.where, was: describe(b), now: describe(e) };
		if (v === 'worse') c.worse.push(change);
		else if (v === 'improved') c.improved.push(change);
	}
	for (const b of baseline.findings) if (!seen.has(b)) c.fixed.push(b);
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
	const find = matcher(old.findings);
	/** @type {string[]} */
	const out = [];
	for (const e of next.findings) {
		const b = find(e);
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
	if (!READS.includes(b.version)) throw new Error(`${label} has version ${b.version}; this tsumikit-check reads ${READS.join(' and ')}`);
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
