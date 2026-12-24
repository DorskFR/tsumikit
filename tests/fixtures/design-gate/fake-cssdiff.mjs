#!/usr/bin/env node
// Stand-in for cssdiff 0.17 following its documented contract (README, docs/config.md). Layout is not computed:
// single-line text wraps past a fixed character budget (nothing clips it, so "truncate" does not excuse it),
// contrast reads inline colours only, an action row is a parent whose children are all controls, four to a row,
// insets are validated but never reported, the text a contrast exception selects is reported as excused.
// With FAKE_CSSDIFF_INLINE_TOKENS, tokens reports inline hex colours. layout --tokens-out writes a census of each
// page's inline hex colours and tag count; tokens reports on that census, or on census files with --census.
import { appendFileSync, existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const args = process.argv.slice(2);
if (process.env.FAKE_CSSDIFF_LOG) appendFileSync(process.env.FAKE_CSSDIFF_LOG, `${JSON.stringify(args)}\n`);
if (args[0] === '--version') {
	process.stdout.write(`cssdiff ${process.env.FAKE_CSSDIFF_VERSION ?? '0.24.0'}\n`);
	process.exit(0);
}
if (process.env.FAKE_CSSDIFF_SLEEP) await new Promise((r) => setTimeout(r, Number(process.env.FAKE_CSSDIFF_SLEEP)));
if (process.env.FAKE_CSSDIFF_GARBAGE) {
	process.stderr.write('cssdiff: panicked\n');
	process.exit(2);
}
const flag = (name) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : undefined;
};
const site = args[args.length - 1];
const list = (dir) =>
	readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? list(join(dir, f)).map((g) => `${f}/${g}`) : f.endsWith('.html') ? [f] : []));
const census = flag('--census');
const pages = census ? [] : list(site).slice(Number(process.env.FAKE_CSSDIFF_DROP ?? 0));
const fail = process.env.FAKE_CSSDIFF_FINDINGS === '1';
// FAKE_CSSDIFF_FINDINGS marks the first page of the viewport, also when the gate passes it a shard of linked pages.
const whole = census ? site : existsSync(join(site, 'assets')) ? dirname(realpathSync(join(site, 'assets'))) : site;
const marked = census ? '' : list(whole).sort()[0];
const pageCensus = (page) => {
	const html = readFileSync(join(site, page), 'utf8');
	const values = new Map([['tags', { category: 'tags', value: String((html.match(/</g) ?? []).length), elements: 1 }]]);
	for (const m of html.matchAll(/style="([^"]*)"/g)) {
		for (const d of m[1].split(';')) {
			const [prop, value] = d.split(':').map((x) => x?.trim());
			if (!value || !/^#[0-9a-f]{3,8}$/i.test(value)) continue;
			const category = /background/.test(prop) || prop.startsWith('--') ? 'background' : 'color';
			const v = values.get(`${category} ${value}`) ?? { category, value, elements: 0 };
			v.elements++;
			values.set(`${category} ${value}`, v);
		}
	}
	return { page, values: [...values.values()] };
};
if (args[0] === 'tokens') {
	const taken = census ? census.split(',').flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).pages) : pages.map(pageCensus);
	const names = taken.map((c) => c.page);
	if (new Set(names).size !== names.length) {
		process.stderr.write('cssdiff: a page is in more than one census\n');
		process.exit(2);
	}
	if (process.env.FAKE_CSSDIFF_PAGES_LOG) appendFileSync(process.env.FAKE_CSSDIFF_PAGES_LOG, `${JSON.stringify(names)}\n`);
	const findings = fail ? [{ kind: 'off-scale', category: 'spacing', value: '13px', elements: 2, page: names[0], element: 'html > body > main' }] : [];
	if (process.env.FAKE_CSSDIFF_INLINE_TOKENS) {
		const seen = new Map();
		for (const c of taken) {
			for (const v of c.values) {
				if (v.category === 'tags') continue;
				const key = `${v.category} ${v.value}`;
				const f = seen.get(key) ?? { kind: 'off-scale', category: v.category, value: v.value, elements: 0, page: c.page, element: 'html > body > main' };
				f.elements += v.elements;
				seen.set(key, f);
			}
		}
		findings.push(...seen.values());
	}
	process.stdout.write(JSON.stringify({ viewports: ['1440x900'], pages: taken.length, categories: [], findings, errors: [] }));
	process.exit(findings.length ? 1 : 0);
}
const tokensOut = flag('--tokens-out');

// --rule names the one rule to check; the gate only asks for zoom-blocked, which no fixture page has.
const only = flag('--rule');

const KEYS = {
	'action-rows': ['name', 'scope', 'max', 'controls', 'ignore'],
	'repeated-actions': ['name', 'scope', 'max', 'item'],
	insets: ['name', 'scope', 'selector', 'min', 'max', 'sides'],
	'single-line': ['name', 'scope', 'selector', 'truncate', 'icon'],
	'unique-text': ['name', 'scope', 'selector'],
	'contrast-exceptions': ['selector', 'reason']
};
let constraints = {};
const configFile = flag('--config');
if (configFile) {
	const json = JSON.parse(readFileSync(configFile, 'utf8'));
	for (const k of Object.keys(json)) if (k !== 'constraints') bad(`${k}: unknown key (expected one of: constraints)`);
	constraints = json.constraints ?? {};
	for (const [kind, entries] of Object.entries(constraints)) {
		if (!KEYS[kind]) bad(`constraints.${kind}: unknown key (expected one of: ${Object.keys(KEYS).join(', ')})`);
		entries.forEach((e, i) => {
			for (const k of Object.keys(e)) if (!KEYS[kind].includes(k)) bad(`constraints.${kind}[${i}].${k}: unknown key (expected one of: ${KEYS[kind].join(', ')})`);
		});
	}
}
function bad(message) {
	process.stderr.write(`cssdiff: config ${configFile}: ${message}\n`);
	process.exit(2);
}

const phone = args.includes('--device');
const widths = phone ? [[390, 844]] : (() => {
	const m = /^(\d+)\.\.(\d+)/.exec(flag('--widths') ?? '1440');
	return m ? [[Number(m[1]), Number(m[2])]] : [[1440, 1440]];
})();
const budget = phone ? 24 : 48;
const requireCoverage = flag('--require-contrast-coverage');
const failOn = (flag('--fail-on') ?? '').split(',').filter(Boolean);

const { JSDOM } = only ? {} : await import('jsdom');
const CONTROL = 'a[href], button, input, select, textarea, [role=button], [role=link], [role=menuitem], [role=tab], [role=checkbox], [role=switch]';
const ITEM = 'li, tr, [role=row], [role=listitem]';

const text = (el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const hidden = (el) =>
	Boolean(
		el.closest('[hidden], [aria-hidden=true], [inert], template, [popover], dialog:not([open])') ||
			(el.closest('[style]') && /display:\s*none/.test(el.closest('[style]').getAttribute('style')))
	);
const name = (el, doc) => {
	const label = el.getAttribute('aria-label');
	if (label) return label.trim();
	const by = el.getAttribute('aria-labelledby');
	if (by) return by.split(/\s+/).map((id) => text(doc.getElementById(id) ?? { textContent: '' })).join(' ');
	return text(el) || el.getAttribute('title') || '';
};
const target = (el) => ['data-target', 'aria-controls', 'href', 'formaction', 'value'].map((a) => el.getAttribute(a)).find((v) => v) ?? '';
function selectorOf(el) {
	const parts = [];
	for (let e = el; e; e = e.parentElement) parts.unshift(e.tagName.toLowerCase() + (e.classList.length ? `.${[...e.classList].join('.')}` : ''));
	return parts.join(' > ');
}
function pathOf(el) {
	const parts = [];
	for (let e = el; e; e = e.parentElement) {
		const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.tagName === e.tagName) : [e];
		parts.unshift(`${e.tagName.toLowerCase()}[${same.indexOf(e) + 1}]`);
	}
	return `/${parts.join('/')}`;
}
const hex = (v) => {
	const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
	if (!m) return null;
	const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
	return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
};
const lum = (rgb) => {
	const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const inline = (el, prop) => {
	for (let e = el; e; e = e.parentElement) {
		const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(e.getAttribute?.('style') ?? '');
		if (m) return m[1];
	}
	return null;
};

const scoped = (doc, scope) => [...doc.querySelectorAll(scope ?? 'html')];
const finding = (rule, el, subject, extra = {}) => ({
	rule,
	severity: 'error',
	element: selectorOf(el),
	path: pathOf(el),
	anchor: selectorOf(el).replace(/\.svelte-[a-z0-9]+/g, ''),
	fingerprint: subject.replace(/\d+(?:\.\d+)?/g, '#'),
	subject,
	widths,
	...extra
});

const report = pages.map((page) => {
	if (only) return { page, findings: [], skipped: [], coverage: [] };
	const doc = new JSDOM(readFileSync(join(site, page), 'utf8')).window.document;
	const findings = [];
	for (const c of constraints['repeated-actions'] ?? []) {
		const max = c.max ?? 1;
		for (const scope of scoped(doc, c.scope)) {
			const groups = new Map();
			for (const el of scope.querySelectorAll(CONTROL)) {
				if (hidden(el) || el.parentElement?.closest(CONTROL)) continue;
				const item = el.closest(c.item ?? ITEM);
				const inScope = item && scope.contains(item) ? item : null;
				const key = `${name(el, doc)}\u0000${target(el)}`;
				const g = groups.get(key) ?? { label: name(el, doc), items: new Map() };
				g.items.set(inScope, (g.items.get(inScope) ?? 0) + 1);
				groups.set(key, g);
			}
			for (const g of groups.values()) {
				for (const n of g.items.values()) {
					if (n > max) findings.push(finding('repeated-action', scope, `"${g.label}" ${n} times, max ${max}`, { role: c.name, selector: c.scope, measured: n, allowed: max }));
				}
			}
		}
	}
	for (const c of constraints['action-rows'] ?? []) {
		const controls = c.controls ?? CONTROL;
		for (const scope of scoped(doc, c.scope)) {
			const own = [...scope.querySelectorAll(controls)].filter(
				(el) => !hidden(el) && !(c.ignore && el.closest(c.ignore)) && !(el.parentElement?.closest(controls) && scope.contains(el.parentElement.closest(controls)))
			);
			const parents = new Set(own.map((el) => el.parentElement));
			let rows = 0;
			for (const parent of parents) {
				const kids = [...parent.children];
				const text = [...parent.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
				if (!text && kids.every((k) => own.includes(k))) rows += Math.ceil(kids.length / 4);
			}
			if (rows > c.max) findings.push(finding('action-rows', scope, `${rows} rows of actions, max ${c.max}`, { role: c.name, selector: c.scope, measured: rows, allowed: c.max }));
		}
	}
	for (const c of constraints['single-line'] ?? []) {
		for (const scope of scoped(doc, c.scope)) {
			for (const el of scope.querySelectorAll(c.selector)) {
				const t = text(el);
				if (hidden(el) || t.length <= budget) continue;
				const lines = Math.ceil(t.length / budget);
				findings.push(finding('single-line', el, `wraps onto ${lines} lines`, { role: c.name, selector: c.selector, measured: lines, allowed: 1 }));
			}
		}
	}
	for (const c of constraints['unique-text'] ?? []) {
		for (const scope of scoped(doc, c.scope)) {
			const seen = new Map();
			for (const el of scope.querySelectorAll(c.selector)) {
				const t = text(el);
				if (!t || hidden(el)) continue;
				if (seen.has(t)) findings.push(finding('unique-text', el, `same text as ${selectorOf(seen.get(t))}`, { role: c.name, selector: c.selector, measured: 2, allowed: 1 }));
				else seen.set(t, el);
			}
		}
	}
	let checked = 0;
	let failed = 0;
	for (const el of doc.body?.querySelectorAll('*') ?? []) {
		if (hidden(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
		checked++;
		const fg = hex(inline(el, 'color') ?? '');
		const bg = hex(inline(el, 'background-color') ?? inline(el, 'background') ?? '');
		if (!fg || !bg) continue;
		const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
		const ratio = (a + 0.05) / (b + 0.05);
		if (ratio < 4.5) {
			failed++;
			findings.push(finding('contrast', el, `${ratio.toFixed(2)}:1, needs 4.5:1`));
		}
	}
	if (fail && page === marked) {
		findings.push({
			rule: 'contrast',
			severity: 'error',
			element: 'html > body > main > p',
			path: '/html[1]/body[1]/main[1]/p[1]',
			anchor: 'html > body > main > p',
			fingerprint: '#:#, needs #:#',
			subject: '1.94:1, needs 4.5:1',
			widths: [[390, 844]]
		});
	}
	const coverage = [
		{
			theme: null,
			viewport_class: phone ? 'compact' : 'expanded',
			checked,
			verified: Number(process.env.FAKE_CSSDIFF_UNVERIFIED) ? Math.max(0, checked - Number(process.env.FAKE_CSSDIFF_UNVERIFIED)) : checked,
			passed: checked - failed,
			failed,
			unverified: Number(process.env.FAKE_CSSDIFF_UNVERIFIED) ? Math.min(checked, Number(process.env.FAKE_CSSDIFF_UNVERIFIED)) : 0,
			reasons: {},
			exceptions: (constraints['contrast-exceptions'] ?? []).flatMap((e) =>
				[...doc.querySelectorAll(e.selector)].filter((el) => text(el) && !hidden(el)).map((el) => ({ path: pathOf(el), reason: e.reason }))
			)
		}
	];
	const skipped = [...(doc.body?.querySelectorAll('[style]') ?? [])]
		.map((el) => ({ el, m: /(text-wrap:\s*(?:pretty|balance)|hyphens:\s*auto)/.exec(el.getAttribute('style') ?? '') }))
		.filter(({ el, m }) => m && text(el) && !hidden(el))
		.map(({ el, m }) => ({ element: selectorOf(el), path: pathOf(el), reason: m[1].replace(/\s+/, ' ') }));
	for (let i = 0; i < Number(process.env.FAKE_CSSDIFF_NOISE ?? 0); i++) {
		findings.push({ ...finding('orphan', doc.body, `a last line holding one short word, note ${i}`), severity: 'warning' });
	}
	return { page, findings, skipped, coverage };
});

if (tokensOut && !process.env.FAKE_CSSDIFF_NO_CENSUS) writeFileSync(tokensOut, JSON.stringify({ version: 1, device: phone ? 'mobile' : 'desktop', viewports: phone ? ['390x844', '844x390'] : ['1440x900'], pages: pages.map(pageCensus) }));
await new Promise((done) => process.stdout.write(JSON.stringify({ viewports: phone ? ['390x844', '844x390'] : ['1440x900'], pages: report, errors: [] }), done));
const blocking = report.some((p) => p.findings.some((f) => f.severity === 'error' && (!failOn.length || failOn.includes(f.rule))));
const short = requireCoverage !== undefined && report.some((p) => p.coverage.some((c) => c.checked && (c.verified / c.checked) * 100 + 0.001 < Number(requireCoverage)));
if (short) process.stderr.write(`contrast coverage under ${requireCoverage}%\n`);
process.exit(process.env.FAKE_CSSDIFF_EXIT ? Number(process.env.FAKE_CSSDIFF_EXIT) : blocking || short ? 1 : 0);
