import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { aggregate, BASELINE_VERSION, compare, growth, parseBaseline, scopeAllowances, scopeDrops } from '../gate/baseline.mjs';
import { mergeConstraints, runCheck } from '../gate/check.mjs';
import { differing, verifyPushed } from '../gate/pushed.mjs';
import { FRESH, renderOnce } from './helpers/design-gate.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
const CLI = join(REPO, 'gate/check-cli.mjs');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-baseline-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
const RENDERED = await renderOnce(join(FIX, 'manifest-good.mjs'), join(TMP, 'rendered'));

/** @param {Record<string, string>} extra */
const envWith = (extra = {}) => {
	const env = { ...process.env };
	for (const k of Object.keys(env)) if (k.startsWith('FAKE_CSSDIFF') || k === 'CSSDIFF_BIN') delete env[k];
	return { ...env, CSSDIFF_BIN: FAKE, ...extra };
};

/** @param {Partial<import('../gate/baseline.mjs').Scope>} over @returns {import('../gate/baseline.mjs').Scope} */
const scope = (over = {}) => ({
	lintRules: ['no-raw-control', 'page-inset', 'raw-action-row'],
	lintPaths: ['src'],
	pages: ['desktop/a.dark.html', 'desktop/a.light.html', 'phone/a.dark.html', 'phone/a.light.html'],
	widths: '320..1440:8',
	stress: ['long'],
	failOn: [],
	constraints: [{ kind: 'action-rows', id: '{"name":"page actions","scope":"main"}', max: 2 }],
	contrastExceptions: [],
	requireContrastCoverage: 100,
	tokens: 'site',
	...over
});

/** @param {string} page @param {number} rows */
const rows = (page, rows) => ({
	stage: 'layout:phone',
	rule: 'action-rows',
	severity: 'error',
	message: `${rows} rows of actions, max 2`,
	page,
	path: '/html[1]/body[1]/main[1]',
	role: 'page actions',
	measured: rows
});
/** @param {string} file @param {number} line */
const raw = (file, line) => ({ stage: 'lint', rule: 'no-raw-control', severity: 'error', message: 'raw <button>; use the Button atom', file, line });

describe('baseline: findings', () => {
	test('a finding is known by what and where, not by its line or its numbers', () => {
		const a = aggregate([raw('src/A.svelte', 3), raw('src/A.svelte', 9), rows('phone/a.dark.html', 5)]);
		assert.equal(a.length, 2);
		assert.equal(a.find((e) => e.stage === 'lint')?.count, 2);
		const [b] = aggregate([rows('phone/a.dark.html', 6)]);
		assert.equal(b.key, a.find((e) => e.rule === 'action-rows')?.key);
	});

	test('a 5-row stack becoming 6 is worse; 6 becoming 5 is improved', () => {
		const base = { version: 1, scope: scope(), findings: aggregate([rows('phone/a.dark.html', 5)]) };
		const worse = compare(base, aggregate([rows('phone/a.dark.html', 6)]), scope());
		assert.equal(worse.worse.length, 1);
		assert.equal(worse.worse[0].was, '5');
		assert.equal(worse.worse[0].now, '6');
		const better = compare({ ...base, findings: aggregate([rows('phone/a.dark.html', 6)]) }, aggregate([rows('phone/a.dark.html', 5)]), scope());
		assert.deepEqual([better.worse.length, better.improved.length], [0, 1]);
	});

	test('growth is caught with the same number of keys: one fixed and one new is not a wash', () => {
		const base = { version: 1, scope: scope(), findings: aggregate([raw('src/A.svelte', 1), raw('src/B.svelte', 1)]) };
		const c = compare(base, aggregate([raw('src/A.svelte', 1), raw('src/C.svelte', 1)]), scope());
		assert.deepEqual(
			[c.new.map((e) => e.where), c.fixed.map((e) => e.where)],
			[['src/C.svelte'], ['src/B.svelte']]
		);
		const twice = compare(base, aggregate([raw('src/A.svelte', 1), raw('src/A.svelte', 2)]), scope());
		assert.equal(twice.worse.length, 1, 'a second copy of a known finding is worse');
	});
});

describe('baseline: no laundering', () => {
	const drops = (/** @type {Partial<import('../gate/baseline.mjs').Scope>} */ over) => scopeDrops(scope(), scope(over));
	test('checking the same or more drops nothing', () => {
		assert.deepEqual(drops({}), []);
		assert.deepEqual(drops({ widths: '320..1440:4', stress: ['cjk', 'long'], pages: [...scope().pages, 'phone/b.dark.html'] }), []);
		assert.deepEqual(drops({ constraints: [{ kind: 'action-rows', id: '{"name":"page actions","scope":"main"}', max: 1 }] }), []);
	});
	test('each way of checking less is named', () => {
		const cases = /** @type {[Partial<import('../gate/baseline.mjs').Scope>, RegExp][]} */ ([
			[{ lintRules: ['page-inset', 'raw-action-row'] }, /lint rule no longer run: no-raw-control/],
			[{ lintRules: null }, /lint rules no longer run/],
			[{ lintPaths: [] }, /lint paths no longer linted: src/],
			[{ pages: ['desktop/a.light.html', 'phone/a.light.html'] }, /2 pages no longer rendered: desktop\/a\.dark\.html, phone\/a\.dark\.html/],
			[{ widths: '320..1440:16' }, /desktop widths 320\.\.1440:8 narrowed to 320\.\.1440:16/],
			[{ stress: [] }, /stress no longer applied: long/],
			[{ failOn: ['contrast'] }, /--fail-on narrowed from every rule to contrast/],
			[{ constraints: [] }, /constraint action-rows .* removed/],
			[{ constraints: [{ kind: 'action-rows', id: '{"name":"page actions","scope":"main"}', max: 3 }] }, /max raised from 2 to 3/],
			[{ contrastExceptions: ['.hero'] }, /contrast exceptions added: \.hero/],
			[{ requireContrastCoverage: 90 }, /coverage lowered from 100% to 90%/],
			[{ tokens: false }, /tokens no longer checked against site/]
		]);
		for (const [over, re] of cases) assert.match(drops(over).join('\n'), re, JSON.stringify(over));
	});
	test('skipped text: a new page is judged on its own findings; a recorded page skipping more checks less', () => {
		const old = scope({ skipped: { 'phone/a.dark.html': 2 } });
		const added = scope({ pages: [...scope().pages, 'phone/b.dark.html'], skipped: { 'phone/a.dark.html': 2, 'phone/b.dark.html': 7 } });
		assert.deepEqual(scopeDrops(old, added), []);
		const more = scope({ skipped: { 'phone/a.dark.html': 3, 'phone/a.light.html': 1 } });
		assert.match(scopeDrops(old, more).join('\n'), /more text blocks skipped by cssdiff \(not checked\) on 2 pages: phone\/a\.dark\.html 2 → 3, phone\/a\.light\.html 0 → 1/);
	});
	test('a contrast exception checks less only where it applies on a recorded page', () => {
		const pages = [...scope().pages, 'phone/b.dark.html'];
		const old = scope({ contrastExceptions: ['.scrim'], exceptionPages: { 'phone/a.dark.html': ['.scrim'] } });
		const fresh = scope({ pages, contrastExceptions: ['.player', '.scrim'], exceptionPages: { 'phone/a.dark.html': ['.scrim'], 'phone/b.dark.html': ['.player', '.scrim'] } });
		assert.deepEqual(scopeDrops(old, fresh), []);
		assert.deepEqual(scopeAllowances(old, fresh), ['1 contrast exception applies only to newly covered pages: .player']);

		const recorded = scope({ pages, contrastExceptions: ['.player', '.scrim'], exceptionPages: { 'phone/a.dark.html': ['.scrim'], 'phone/a.light.html': ['.player'], 'phone/b.dark.html': ['.player'] } });
		assert.deepEqual(scopeDrops(old, recorded), ['contrast exception .player added on 1 recorded page: phone/a.light.html']);
		assert.deepEqual(scopeAllowances(old, recorded), []);

		const spread = scope({ contrastExceptions: ['.scrim'], exceptionPages: { 'phone/a.dark.html': ['.scrim'], 'desktop/a.dark.html': ['.scrim'] } });
		assert.deepEqual(scopeDrops(old, spread), ['contrast exception .scrim newly applies on 1 recorded page: desktop/a.dark.html']);

		const unrecorded = scope({ contrastExceptions: ['.scrim'] });
		assert.deepEqual(scopeDrops(unrecorded, fresh), [], 'a file without the per-page record still knows its pages');
		assert.deepEqual(scopeAllowances(unrecorded, fresh), ['1 contrast exception applies only to newly covered pages: .player']);
		assert.deepEqual(scopeDrops(unrecorded, recorded), ['contrast exception .player added on 1 recorded page: phone/a.light.html']);
		assert.match(scopeDrops(old, scope({ pages, contrastExceptions: ['.player', '.scrim'] })).join('\n'), /contrast exceptions added: \.player/);
	});
	test('a newer baseline file may not add, grow or check less', () => {
		const old = { version: 1, scope: scope(), findings: aggregate([rows('phone/a.dark.html', 5), raw('src/A.svelte', 1)]) };
		assert.deepEqual(growth(old, { ...old, findings: aggregate([rows('phone/a.dark.html', 5)]) }), []);
		const g = growth(old, {
			version: 1,
			scope: scope({ stress: [] }),
			findings: aggregate([rows('phone/a.dark.html', 6), raw('src/A.svelte', 1), raw('src/B.svelte', 1)])
		});
		assert.match(g.join('\n'), /grown: action-rows phone\/a\.dark\.html \/html\[1\]\/body\[1\]\/main\[1\] \(5 → 6\)/);
		assert.match(g.join('\n'), /added: no-raw-control src\/B\.svelte/);
		assert.match(g.join('\n'), /checks less: stress no longer applied: long/);
		assert.deepEqual(growth(null, old), []);
	});
});

describe('constraints', () => {
	test('the kit defaults merge with a consumer file: same name replaces, new names add', () => {
		const file = join(TMP, 'constraints.json');
		writeFileSync(
			file,
			JSON.stringify({
				constraints: {
					'action-rows': [{ name: 'page actions', scope: 'main', max: 1 }],
					'single-line': [{ name: 'tab label', scope: '[role=tablist]', selector: '[role=tab]' }]
				}
			})
		);
		const m = mergeConstraints(file);
		assert.deepEqual(m['action-rows'], [{ name: 'page actions', scope: 'main', max: 1 }]);
		assert.deepEqual(
			m['single-line'].map((e) => e.name),
			['nav label', 'button label', 'tab label']
		);
		assert.ok(m['repeated-actions'].length > 0);
		assert.deepEqual(Object.keys(mergeConstraints(file, false)), ['action-rows', 'single-line']);
		writeFileSync(file, JSON.stringify({ constraints: { 'action-row': [] } }));
		assert.throws(() => mergeConstraints(file), /unknown constraint "action-row"/);
	});
});

/** @param {string} name @param {Record<string, unknown>} [over] */
function consumer(name, over = {}) {
	const dir = join(TMP, name);
	mkdirSync(join(dir, 'lint'), { recursive: true });
	cpSync(RENDERED, join(dir, 'out'), { recursive: true });
	copyFileSync(join(FIX, 'lint-bad/Bad.svelte'), join(dir, 'lint/Bad.svelte'));
	const write = (/** @type {Record<string, unknown>} */ extra = {}) =>
		writeFileSync(
			join(dir, 'check.config.mjs'),
			`export default ${JSON.stringify({
				manifest: join(FIX, 'manifest-good.mjs'),
				out: join(dir, 'out'),
				themes: ['light', 'dark'],
				baseline: './baseline.json',
				lint: { paths: ['./lint'] },
				...over,
				...extra
			})};\n`
		);
	write();
	/** @param {string[]} args @param {Record<string, string>} [env] */
	const cli = (args = [], env = {}) => {
		rmSync(join(dir, 'out/.cssdiff-cache'), { recursive: true, force: true });
		return spawnSync(process.execPath, [CLI, '--config', join(dir, 'check.config.mjs'), ...args], { env: envWith(env), encoding: 'utf8' });
	};
	return { dir, write, cli, baseline: () => JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')) };
}

describe('tsumikit-check: a baseline that only shrinks', () => {
	test('record, pass on known findings, fail on new and worse ones, prune fixed ones', () => {
		const c = consumer('shrink');
		const first = c.cli([], { FAKE_CSSDIFF_FINDINGS: '1' });
		assert.equal(first.status, 1, 'no baseline yet: every finding fails');
		assert.match(first.stdout, /skip {4}baseline {7}no \.\/baseline\.json yet/);

		const init = c.cli(['--update-baseline'], { FAKE_CSSDIFF_FINDINGS: '1' });
		assert.equal(init.status, 0, init.stdout + init.stderr);
		assert.match(init.stdout, /baseline: wrote .*baseline\.json: 4 findings recorded/);
		const recorded = c.baseline();
		assert.deepEqual(recorded.findings.map((/** @type {any} */ e) => e.rule).sort(), ['contrast', 'contrast', 'no-raw-control', 'spacing:off-scale']);

		const known = c.cli([], { FAKE_CSSDIFF_FINDINGS: '1' });
		assert.equal(known.status, 0, known.stdout);
		assert.match(known.stdout, /ok {6}lint {11}1 problem in 1 files; all 1 in the baseline/);

		copyFileSync(join(FIX, 'lint-bad/Bad.svelte'), join(c.dir, 'lint/Worse.svelte'));
		const added = c.cli([], { FAKE_CSSDIFF_FINDINGS: '1' });
		assert.equal(added.status, 1);
		assert.match(added.stdout, /FAIL {4}lint .*; 1 in the baseline .*\n {8}no-raw-control {3}lint\/Worse\.svelte:1/);
		const refused = c.cli(['--update-baseline'], { FAKE_CSSDIFF_FINDINGS: '1' });
		assert.equal(refused.status, 1);
		assert.match(refused.stdout, /baseline update refused: not written: a baseline only shrinks\.\n {2}new: no-raw-control lint\/Worse\.svelte/);
		assert.deepEqual(c.baseline(), recorded, 'a refused update leaves the file as it was');
		rmSync(join(c.dir, 'lint/Worse.svelte'));

		const fixed = c.cli([]);
		assert.equal(fixed.status, 1, 'fixed entries must be pruned');
		assert.match(fixed.stdout, /FAIL {4}baseline {7}4 recorded, 3 fixed; run tsumikit-check --update-baseline to shrink it/);
		const pruned = c.cli(['--update-baseline']);
		assert.equal(pruned.status, 0, pruned.stdout);
		assert.match(pruned.stdout, /3 fixed removed, 0 improved lowered, 1 left/);
		assert.equal(c.baseline().findings.length, 1);
		assert.equal(c.cli([]).status, 0);
	});

	test('dropping a theme, disabling a lint rule, narrowing the rules or skipping an entry fails', async () => {
		const c = consumer('launder');
		assert.equal(c.cli(['--update-baseline'], { FAKE_CSSDIFF_FINDINGS: '1' }).status, 0);
		const base = {
			manifest: join(FIX, 'manifest-good.mjs'),
			out: join(c.dir, 'out'),
			themes: ['light', 'dark'],
			baseline: './baseline.json',
			lint: { paths: ['./lint'] }
		};
		/** @param {Partial<import('../gate/check.mjs').CheckConfig>} over */
		const run = (over) => runCheck({ ...base, ...over }, { dir: c.dir, cache: FRESH, env: envWith({ FAKE_CSSDIFF_FINDINGS: '1' }) });
		const why = (/** @type {Awaited<ReturnType<typeof runCheck>>} */ r) =>
			r.stages.find((s) => s.stage === 'baseline')?.findings.map((f) => f.message).join('\n') ?? '';

		const noDark = await run({ themes: ['light'] });
		assert.equal(noDark.ok, false);
		assert.match(why(noDark), /3 pages no longer rendered: desktop\/album\.dark\.html, phone\/album\.dark\.html, phone\/single\.dark\.html/);

		const disabled = await run({ lint: { paths: ['./lint'], disable: ['no-raw-color'] } });
		assert.equal(disabled.ok, false);
		assert.match(why(disabled), /lint rule no longer run: no-raw-color/);

		const narrowed = await run({ lint: { paths: ['./lint'], rules: ['no-raw-control'] } });
		assert.equal(narrowed.ok, false);
		const lint = narrowed.stages.find((s) => s.stage === 'lint');
		assert.equal(lint?.status, 'error');
		assert.match(String(lint?.summary), /tsumikit-lint ran without the composition rules raw-action-row, duplicate-action-id, page-inset/);

		const failOn = await run({ cssdiff: { failOn: ['overflow'] } });
		assert.match(why(failOn), /--fail-on narrowed from every rule to overflow/);

		const manifest = join(c.dir, 'manifest-skip.mjs');
		writeFileSync(
			manifest,
			`import m from ${JSON.stringify(join(FIX, 'manifest-good.mjs'))};\nexport default { ...m, vite: ${JSON.stringify(join(FIX, 'vite.config.mjs'))}, css: [${JSON.stringify(join(FIX, 'app.css'))}], entries: m.entries.map((e) => e.id === 'single' ? { ...e, view: ${JSON.stringify(join(FIX, 'views/Album.svelte'))}, fixture: ${JSON.stringify(join(FIX, 'fixtures-single.js'))}, skip: 'later' } : { ...e, view: ${JSON.stringify(join(FIX, 'views/Album.svelte'))}, fixture: ${JSON.stringify(join(FIX, 'fixtures-album.js'))} }) };\n`
		);
		const skipped = await run({ manifest });
		assert.equal(skipped.ok, false);
		assert.match(why(skipped), /2 pages no longer rendered: phone\/single\.dark\.html, phone\/single\.light\.html/);
	});

	test('the result is bound to its inputs: a changed view changes the digest', async () => {
		const c = consumer('digest', { baseline: undefined });
		const cfg = { manifest: join(FIX, 'manifest-good.mjs'), out: join(c.dir, 'out'), lint: { paths: ['./lint'] } };
		const a = await runCheck(cfg, { dir: c.dir, cache: FRESH, env: envWith() });
		const b = await runCheck(cfg, { dir: c.dir, cache: FRESH, env: envWith() });
		assert.equal(a.inputs.digest, b.inputs.digest);
		assert.ok(a.inputFiles.includes(join(FIX, 'views/Album.svelte')), 'the view is an input');
		assert.ok(a.inputFiles.includes(join(c.dir, 'lint/Bad.svelte')), 'a linted file is an input');
		writeFileSync(join(c.dir, 'lint/Bad.svelte'), '<p>fine</p>\n');
		const d = await runCheck(cfg, { dir: c.dir, cache: FRESH, env: envWith() });
		assert.notEqual(d.inputs.digest, a.inputs.digest);
		const other = await runCheck(cfg, { dir: c.dir, cache: FRESH, env: envWith({ FAKE_CSSDIFF_VERSION: '0.24.1' }) });
		assert.notEqual(other.inputs.digest, d.inputs.digest, 'the cssdiff version is part of the inputs');
	});
});

describe('tsumikit-check: contrast exceptions on newly covered pages', () => {
	/** @param {string} cwd @param {string[]} args */
	const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim();

	test('an exception applying only to pages new to the baseline is recorded and pushed, from an old file too; on a recorded page it checks less', () => {
		const c = consumer('exception-scope');
		/** @param {string} name @param {string} filter */
		const manifest = (name, filter) => {
			const file = join(c.dir, name);
			writeFileSync(
				file,
				`import m from ${JSON.stringify(join(FIX, 'manifest-good.mjs'))};\nexport default { ...m, vite: ${JSON.stringify(join(FIX, 'vite.config.mjs'))}, css: [${JSON.stringify(join(FIX, 'app.css'))}], entries: m.entries.filter((e) => ${filter}).map((e) => ({ ...e, view: ${JSON.stringify(join(FIX, 'views/Album.svelte'))}, fixture: ${JSON.stringify(join(FIX, 'fixtures-album.js'))}, ...(e.id === 'single' ? { fixture: ${JSON.stringify(join(FIX, 'fixtures-single.js'))} } : {}) })) };\n`
			);
			return file;
		};
		const albumOnly = manifest('manifest-album.mjs', "e.id === 'album'");
		const full = manifest('manifest-full.mjs', 'true');
		/** @param {string} selector */
		const except = (selector) => {
			writeFileSync(join(c.dir, 'constraints.json'), JSON.stringify({ constraints: { 'contrast-exceptions': [{ selector, reason: 'text over a playing video' }] } }));
			c.write({ manifest: full, cssdiff: { config: './constraints.json' } });
		};
		const file = join(c.dir, 'baseline.json');

		c.write({ manifest: albumOnly });
		const first = c.cli(['--update-baseline']);
		assert.equal(first.status, 0, first.stdout + first.stderr);
		const before = c.baseline();
		assert.deepEqual(before.scope.exceptionPages, {});

		except('li:only-child');
		const covered = c.cli([]);
		assert.equal(covered.status, 0, covered.stdout + covered.stderr);
		assert.match(covered.stdout, /baseline .*1 contrast exception applies only to newly covered pages: li:only-child/);
		const update = c.cli(['--update-baseline']);
		assert.equal(update.status, 0, update.stdout + update.stderr);
		assert.match(update.stdout, /recorded 1 contrast exception applies only to newly covered pages: li:only-child/);
		const after = c.baseline();
		assert.deepEqual(after.scope.exceptionPages, { 'phone/single.dark.html': ['li:only-child'], 'phone/single.light.html': ['li:only-child'] });
		assert.equal(c.cli([]).status, 0);

		const repo = join(c.dir, 'repo');
		mkdirSync(repo);
		git(repo, ['init', '-q']);
		const tree = (/** @type {object} */ b) => {
			writeFileSync(join(repo, 'baseline.json'), JSON.stringify(b));
			git(repo, ['add', '-A']);
			return git(repo, ['write-tree']);
		};
		const remote = tree(before);
		const push = (/** @type {object} */ b) =>
			verifyPushed({ cwd: repo, lines: [{ localRef: 'refs/heads/main', localSha: tree(b), remoteRef: 'refs/heads/main', remoteSha: remote }], inputs: [], before: new Map(), baseline: join(repo, 'baseline.json') });
		const pushed = push(after);
		assert.deepEqual(pushed.problems, []);
		assert.deepEqual(pushed.notes, ['refs/heads/main: 1 contrast exception applies only to newly covered pages: li:only-child']);

		writeFileSync(file, JSON.stringify(before));
		except('li');
		const wide = c.cli([]);
		assert.equal(wide.status, 1);
		assert.match(wide.stdout, /checks less than the baseline: contrast exception li added on 4 recorded pages: desktop\/album\.dark\.html, desktop\/album\.light\.html, phone\/album\.dark\.html, phone\/album\.light\.html/);
		const refused = c.cli(['--update-baseline']);
		assert.equal(refused.status, 1);
		assert.match(refused.stdout, /not written: a baseline only shrinks\.\n {2}checks less: contrast exception li added on 4 recorded pages/);
		assert.deepEqual(c.baseline(), before);
		const widePages = Object.fromEntries([...before.scope.pages, 'phone/single.dark.html', 'phone/single.light.html'].map((p) => [p, ['li']]));
		const widePush = push({ ...after, scope: { ...after.scope, contrastExceptions: ['li'], exceptionPages: widePages } });
		assert.match(widePush.problems.join('\n'), /baseline grows over [0-9a-f]{12}: checks less: contrast exception li added on 4 recorded pages/);

		const { exceptionPages, ...oldScope } = before.scope;
		const legacy = { ...before, scope: oldScope };
		writeFileSync(file, JSON.stringify(legacy));
		const oldWide = c.cli([]);
		assert.equal(oldWide.status, 1);
		assert.match(oldWide.stdout, /checks less than the baseline: contrast exception li added on 4 recorded pages/);
		assert.equal(c.cli(['--update-baseline']).status, 1);
		assert.deepEqual(c.baseline(), legacy, 'a refused update leaves the old file as it was');
		assert.equal(push({ ...after, scope: { ...after.scope, exceptionPages: undefined } }).problems.length, 1, 'a pushed file without the record is never loosened');

		except('li:only-child');
		const migrated = c.cli(['--update-baseline']);
		assert.equal(migrated.status, 0, migrated.stdout + migrated.stderr);
		assert.match(migrated.stdout, /recorded 1 contrast exception applies only to newly covered pages: li:only-child/);
		assert.deepEqual(c.baseline().scope.exceptionPages, after.scope.exceptionPages);
		assert.equal(c.cli([]).status, 0);
		const legacyRemote = tree(legacy);
		const fromLegacy = verifyPushed({
			cwd: repo,
			lines: [{ localRef: 'refs/heads/main', localSha: tree(c.baseline()), remoteRef: 'refs/heads/main', remoteSha: legacyRemote }],
			inputs: [],
			before: new Map(),
			baseline: join(repo, 'baseline.json')
		});
		assert.deepEqual(fromLegacy.problems, []);
		assert.deepEqual(fromLegacy.notes, ['refs/heads/main: 1 contrast exception applies only to newly covered pages: li:only-child']);
	});
});

describe('tsumikit-check --pushed', () => {
	/** @param {string} cwd @param {string[]} args */
	const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim();
	/** Snapshot of the index as a tree: what a pushed commit holds, without making a commit. */
	const tree = (/** @type {string} */ cwd) => {
		git(cwd, ['add', '-A']);
		return git(cwd, ['write-tree']);
	};
	const ZERO = '0'.repeat(40);

	test('checks the working tree only when the files it reads equal the pushed content', () => {
		const repo = join(TMP, 'repo');
		mkdirSync(repo, { recursive: true });
		git(repo, ['init', '-q']);
		cpSync(join(FIX, 'views/Album.svelte'), join(repo, 'Album.svelte'));
		cpSync(join(FIX, 'fixtures-album.js'), join(repo, 'album.js'));
		cpSync(join(FIX, 'views/stripe.svg'), join(repo, 'stripe.svg'));
		writeFileSync(join(repo, '.gitignore'), 'out/\n');
		writeFileSync(
			join(repo, 'manifest.mjs'),
			`export default { vite: ${JSON.stringify(join(FIX, 'vite.config.mjs'))}, css: [${JSON.stringify(join(FIX, 'app.css'))}], baseTheme: 'light', entries: [{ id: 'album', view: './Album.svelte', fixture: './album.js' }] };\n`
		);
		writeFileSync(join(repo, 'check.config.mjs'), `export default ${JSON.stringify({ manifest: './manifest.mjs', out: './out', themes: ['light'], lint: { paths: ['./Album.svelte'] } })};\n`);
		const pushed = tree(repo);
		const hook = (/** @type {string} */ sha) =>
			spawnSync(process.execPath, [CLI, '--config', join(repo, 'check.config.mjs'), '--pushed'], {
				input: `refs/heads/main ${sha} refs/heads/main ${ZERO}\n`,
				env: envWith(),
				encoding: 'utf8'
			});
		const clean = hook(pushed);
		assert.equal(clean.status, 0, clean.stdout + clean.stderr);
		assert.match(clean.stdout, /pushed refs\/heads\/main@/);

		writeFileSync(join(repo, 'notes.txt'), 'unrelated\n');
		assert.equal(hook(pushed).status, 0, 'a file the check does not read may differ');

		writeFileSync(join(repo, 'Album.svelte'), readFileSync(join(repo, 'Album.svelte'), 'utf8').replace('<h1', '<h1 class="x"'));
		const dirty = hook(pushed);
		assert.equal(dirty.status, 1);
		assert.match(dirty.stdout, /pushed: FAIL refs\/heads\/main \([0-9a-f]{12}\): the working tree differs from the pushed commit in 1 file the check read: Album\.svelte/);
		assert.ok(differing(repo, pushed).has(join(repo, 'Album.svelte')));

		const nothing = spawnSync(process.execPath, [CLI, '--config', join(repo, 'check.config.mjs'), '--pushed'], { input: `(delete) ${ZERO} refs/heads/x ${pushed}\n`, env: envWith(), encoding: 'utf8' });
		assert.equal(nothing.status, 0);
		assert.match(nothing.stdout, /nothing pushed to check/);
	});

	test('a pushed baseline may shrink but not grow over what the remote has', () => {
		const repo = join(TMP, 'repo-baseline');
		mkdirSync(repo, { recursive: true });
		git(repo, ['init', '-q']);
		const file = join(repo, 'baseline.json');
		const write = (/** @type {object[]} */ findings, over = {}) => writeFileSync(file, JSON.stringify({ version: 1, scope: scope(over), findings }));
		write(aggregate([rows('phone/a.dark.html', 5), raw('src/A.svelte', 1)]));
		const remote = tree(repo);
		write(aggregate([rows('phone/a.dark.html', 5)]));
		const shrunk = tree(repo);
		write(aggregate([rows('phone/a.dark.html', 6), raw('src/A.svelte', 1)]), { pages: ['phone/a.light.html'] });
		const grown = tree(repo);
		const check = (/** @type {string} */ local) =>
			verifyPushed({ cwd: repo, lines: [{ localRef: 'refs/heads/main', localSha: local, remoteRef: 'refs/heads/main', remoteSha: remote }], inputs: [], before: new Map(), baseline: file });
		assert.deepEqual(check(shrunk).problems, []);
		const g = check(grown).problems.join('\n');
		assert.match(g, /baseline grows over [0-9a-f]{12}: grown: action-rows/);
		assert.match(g, /checks less: 3 pages no longer rendered/);
		const fresh = verifyPushed({ cwd: repo, lines: [{ localRef: 'refs/heads/new', localSha: shrunk, remoteRef: 'refs/heads/new', remoteSha: ZERO }], inputs: [], before: new Map(), baseline: file });
		assert.deepEqual(fresh.problems, []);
	});
});

describe('baseline keys', () => {
	/** @param {{ element: string, path: string, anchor: string }} at @param {string} subject */
	const wraps = (at, subject = 'wraps onto 2 lines') => ({
		stage: 'layout:phone',
		rule: 'single-line',
		severity: 'error',
		message: subject,
		page: 'phone/a.dark.html',
		...at,
		fingerprint: subject.replace(/\d+/g, '#'),
		role: 'button label'
	});
	const before = { element: 'main > button.btn.svelte-1n46o8q > span.btn-label', path: '/html[1]/body[1]/main[1]/button[2]/span[1]', anchor: 'main > button.btn > span.btn-label' };

	test('a rebuilt scoped class or a sibling added above keeps a finding known; a moved element does not', () => {
		const base = { version: BASELINE_VERSION, scope: scope(), findings: aggregate([wraps(before)]) };
		const rebuilt = { element: 'main > button.btn.svelte-9zz0abc > span.btn-label', path: '/html[1]/body[1]/main[1]/button[3]/span[1]', anchor: before.anchor };
		const same = compare(base, aggregate([wraps(rebuilt, 'wraps onto 3 lines')]), scope());
		assert.deepEqual([same.new.length, same.fixed.length], [0, 0]);
		const moved = { ...rebuilt, anchor: 'main > aside > button.btn > span.btn-label' };
		const other = compare(base, aggregate([wraps(moved)]), scope());
		assert.deepEqual([other.new.length, other.fixed.length], [1, 1]);
	});

	test('a version 1 file is read by its old keys, flagged for a rewrite, and an upgraded file does not count as growth', () => {
		const current = aggregate([wraps(before)]);
		const v1 = parseBaseline(
			{ version: 1, scope: scope(), findings: current.map(({ legacy, ...e }) => ({ ...e, key: /** @type {string} */ (legacy) })) },
			'old.json'
		);
		const c = compare(v1, current, scope());
		assert.deepEqual([c.new.length, c.fixed.length, c.legacy], [0, 0, true]);
		assert.equal(compare({ ...v1, version: BASELINE_VERSION, findings: current }, current, scope()).legacy, false);
		assert.deepEqual(growth(v1, { version: BASELINE_VERSION, scope: scope(), findings: current }), []);
		assert.throws(() => parseBaseline({ version: 3, scope: scope(), findings: [] }, 'new.json'), /new\.json has version 3; this tsumikit-check reads 1 and 2/);
	});
});
