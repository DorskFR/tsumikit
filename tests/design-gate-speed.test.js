import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { breakpointWidths, DEFAULT_CONSTRAINTS, entryFilter, FULL_SWEEP, loadCheckConfig, resolveWidths, runCheck, textBlocks, updateBaseline } from '../gate/check.mjs';
import { scopeDrops } from '../gate/baseline.mjs';
import { CACHED_TOOLS, layoutCode, shard } from '../gate/cssdiff.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
const CLI = join(REPO, 'gate/check-cli.mjs');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-speed-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

/** @param {Record<string, string>} [extra] */
const envWith = (extra = {}) => {
	const env = { ...process.env };
	for (const k of Object.keys(env)) if (k === 'CSSDIFF_BIN' || k.startsWith('FAKE_CSSDIFF')) delete env[k];
	return { ...env, CSSDIFF_BIN: FAKE, ...extra };
};

/** @param {string} name */
function appCopy(name) {
	const dir = join(TMP, name);
	cpSync(FIX, dir, { recursive: true });
	writeFileSync(join(dir, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
	return dir;
}

/** @param {string} dir @param {Partial<import('../gate/check.mjs').CheckConfig>} [over] */
const config = (dir, over = {}) => ({ manifest: './manifest-good.mjs', out: join(dir, 'out'), lint: { paths: ['./views'] }, ...over });

/** @param {string} log */
const calls = (log) =>
	readFileSync(log, 'utf8')
		.trim()
		.split('\n')
		.filter(Boolean)
		.map((l) => /** @type {string[]} */ (JSON.parse(l)))
		.filter((a) => a[0] !== '--version');

/** @param {Awaited<ReturnType<typeof runCheck>>} r @param {string} stage */
const stage = (r, stage) => /** @type {import('../gate/check.mjs').StageResult} */ (r.stages.find((s) => s.stage === stage));

/** @param {import('../gate/check.mjs').StageResult} s */
const keys = (s) => s.findings.map((f) => [f.page, f.rule, f.path, f.message].join('|')).sort();

describe('tsumikit-check: desktop widths', () => {
	test('the default checks every kit breakpoint and the pixel on each side, plus 320, 390, 768, 1280 and 1440', () => {
		assert.equal(breakpointWidths(), '320,390,639,640,641,767,768,769,1023,1024,1025,1280,1440');
		assert.deepEqual(resolveWidths(undefined), { policy: 'breakpoints', widths: breakpointWidths() });
		assert.deepEqual(resolveWidths('breakpoints', true), { policy: 'full', widths: FULL_SWEEP });
		assert.deepEqual(resolveWidths('full'), { policy: 'full', widths: '320..1440:8' });
		assert.deepEqual(resolveWidths('360,1200'), { policy: 'custom', widths: '360,1200' });
		assert.throws(() => resolveWidths('wide'), /widths "wide" is not "breakpoints", "full"/);
	});

	test('a width list goes to cssdiff as viewports, a range as --widths; --full-sweep switches to every 8px', async () => {
		const dir = appCopy('widths');
		const log = join(TMP, 'widths.log');
		writeFileSync(log, '');
		await runCheck(config(dir), { dir, cache: false, env: envWith({ FAKE_CSSDIFF_LOG: log }) });
		const desktop = calls(log).find((a) => a[0] === 'layout' && !a.includes('--device') && !a.includes('--rule'));
		const viewports = desktop?.[desktop.indexOf('--viewport') + 1];
		assert.equal(viewports, breakpointWidths().split(',').map((w) => `${w}x900`).join(','));
		writeFileSync(log, '');
		await runCheck(config(dir), { dir, cache: false, fullSweep: true, env: envWith({ FAKE_CSSDIFF_LOG: log }) });
		const full = calls(log).find((a) => a[0] === 'layout' && !a.includes('--device') && !a.includes('--rule'));
		assert.deepEqual(full?.slice(full.indexOf('--widths'), full.indexOf('--widths') + 2), ['--widths', '320..1440:8']);
	});

	test('a baseline recorded with the full sweep fails a run on the breakpoint widths: it checks less', async () => {
		const dir = appCopy('widths-baseline');
		const cfg = config(dir, { baseline: './baseline.json' });
		const env = envWith({ FAKE_CSSDIFF_FINDINGS: '1' });
		const nightly = await runCheck(cfg, { dir, fullSweep: true, env });
		assert.equal(updateBaseline(nightly).ok, true);
		const recorded = JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8'));
		assert.equal(recorded.scope.widths, '320..1440:8');
		const daily = await runCheck(cfg, { dir, env });
		const b = stage(daily, 'baseline');
		assert.equal(b.status, 'fail');
		assert.ok(b.findings.some((f) => f.rule === 'checks-less' && /desktop widths 320\.\.1440:8 narrowed to 320,390,639/.test(f.message)));
	});

	test('a config with widths cssdiff cannot read is refused when loaded', async () => {
		const file = join(TMP, 'bad-widths.config.mjs');
		writeFileSync(file, "export default { manifest: './m.mjs', widths: 'wide' };\n");
		await assert.rejects(loadCheckConfig(file), /bad-widths\.config\.mjs: widths "wide"/);
	});
});

describe('tsumikit-check: cssdiff cache', () => {
	test('unchanged pages reuse their findings, which still fail; a changed entry re-runs only its pages', async () => {
		const dir = appCopy('cache');
		const log = join(TMP, 'cache.log');
		writeFileSync(log, '');
		const env = envWith({ FAKE_CSSDIFF_FINDINGS: '1', FAKE_CSSDIFF_LOG: log });
		const first = await runCheck(config(dir), { dir, env });
		assert.equal(stage(first, 'layout:phone').status, 'fail');
		assert.ok(calls(log).some((a) => a[0] === 'layout'));

		writeFileSync(log, '');
		const second = await runCheck(config(dir), { dir, env });
		assert.deepEqual(calls(log), [], 'no cssdiff call for unchanged pages');
		for (const s of ['layout:phone', 'layout:desktop', 'tokens']) {
			assert.equal(stage(second, s).status, stage(first, s).status, s);
			assert.deepEqual(keys(stage(second, s)), keys(stage(first, s)), s);
		}
		assert.match(stage(second, 'layout:phone').summary, /0 checked, 4 unchanged since the last run/);
		assert.match(stage(second, 'tokens').summary, /no page changed since the last run/);
		assert.equal(second.ok, false, 'cached findings still fail the run');

		writeFileSync(join(dir, 'fixtures-single.js'), "export default () => ({ title: 'Single', tracks: ['Only', 'Bonus'] });\n");
		writeFileSync(log, '');
		const third = await runCheck(config(dir), { dir, env });
		assert.match(stage(third, 'layout:phone').summary, /2 checked, 2 unchanged since the last run/);
		assert.match(stage(third, 'layout:desktop').summary, /0 checked, 2 unchanged since the last run/, 'single has no desktop page');
		assert.ok(calls(log).some((a) => a[0] === 'tokens'), 'tokens compare every page, so one change re-runs them');
	});

	test('another cssdiff version or other arguments re-run every page', async () => {
		const dir = appCopy('cache-key');
		const log = join(TMP, 'cache-key.log');
		writeFileSync(log, '');
		await runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_LOG: log }) });
		writeFileSync(log, '');
		await runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_LOG: log, FAKE_CSSDIFF_VERSION: '0.24.1' }) });
		assert.ok(calls(log).filter((a) => a[0] === 'layout').length >= 2, 'a new cssdiff version checks again');
		writeFileSync(log, '');
		await runCheck(config(dir, { cssdiff: { stress: ['long'] } }), { dir, env: envWith({ FAKE_CSSDIFF_LOG: log, FAKE_CSSDIFF_VERSION: '0.24.1' }) });
		assert.ok(calls(log).filter((a) => a[0] === 'layout').length >= 2, 'new arguments check again');
	});

	test('runs with different cssdiff binaries on one output keep each other\'s results; the least recently used beyond CACHED_TOOLS go', async () => {
		const dir = appCopy('cache-tools');
		const log = join(TMP, 'cache-tools.log');
		const run = (/** @type {string} */ version) => runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_LOG: log, FAKE_CSSDIFF_VERSION: version }) });
		await run('0.24.0');
		await run('0.24.1');
		writeFileSync(log, '');
		const back = await run('0.24.0');
		assert.deepEqual(calls(log), [], 'the 0.24.1 run left the 0.24.0 results in place');
		assert.match(stage(back, 'layout:desktop').summary, /0 checked, 2 unchanged since the last run/);
		assert.match(stage(back, 'tokens').summary, /no page changed since the last run/);
		const cache = join(dir, 'out', '.cssdiff-cache');
		for (let i = 2; i < 2 + CACHED_TOOLS; i++) await run(`0.24.${i}`);
		assert.equal(readdirSync(cache).length, CACHED_TOOLS);
		writeFileSync(log, '');
		await run('0.24.0');
		assert.ok(calls(log).some((a) => a[0] === 'layout'), 'the least recently used binary lost its results');
	});

	test('fails closed: a shard that drops a page or whose exit code disagrees with its findings is an error, and nothing is cached', async () => {
		const dir = appCopy('cache-closed');
		const dropped = await runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_DROP: '1' }) });
		assert.equal(stage(dropped, 'layout:phone').status, 'error');
		assert.match(stage(dropped, 'layout:phone').summary, /cssdiff checked 3 of 4 pages/);
		const lying = await runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_FINDINGS: '1', FAKE_CSSDIFF_EXIT: '0' }) });
		assert.equal(stage(lying, 'layout:phone').status, 'error');
		assert.match(stage(lying, 'layout:phone').summary, /cssdiff exited 0 but its findings mean exit 1/);
		const log = join(TMP, 'closed.log');
		writeFileSync(log, '');
		const honest = await runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_FINDINGS: '1', FAKE_CSSDIFF_LOG: log }) });
		assert.equal(stage(honest, 'layout:phone').status, 'fail');
		assert.ok(calls(log).some((a) => a[0] === 'layout'), 'the failed runs left nothing to reuse');
	});
});

describe('tsumikit-check: tokens', () => {
	test('identical pages are checked once and counted as checked; their findings still fail', async () => {
		const dir = appCopy('tokens-once');
		const log = join(TMP, 'tokens-once.log');
		writeFileSync(log, '');
		const r = await runCheck(config(dir), { dir, env: envWith({ FAKE_CSSDIFF_FINDINGS: '1', FAKE_CSSDIFF_PAGES_LOG: log }) });
		const sent = /** @type {string[]} */ (JSON.parse(readFileSync(log, 'utf8')));
		assert.deepEqual(sent.map((p) => p.split('/')[1]).sort(), ['album.dark.html', 'album.light.html', 'single.dark.html', 'single.light.html']);
		const tokens = stage(r, 'tokens');
		assert.equal(tokens.status, 'fail');
		assert.match(tokens.summary, /^1 value off the scale on 6 pages; 2 pages identical to another checked once$/);
	});

	test('a run on some entries keeps the full run\'s cached result', async () => {
		const dir = appCopy('tokens-entries');
		const log = join(TMP, 'tokens-entries.log');
		const env = envWith({ FAKE_CSSDIFF_LOG: log });
		await runCheck(config(dir), { dir, env });
		await runCheck(config(dir), { dir, env, entries: ['sing*'] });
		writeFileSync(log, '');
		const full = await runCheck(config(dir), { dir, env });
		assert.deepEqual(calls(log), []);
		assert.match(stage(full, 'tokens').summary, /no page changed since the last run/);
	});
});

describe('tsumikit-check: shards and jobs', () => {
	test('shards split the pages over several cssdiff calls and merge to the same findings as one call', async () => {
		const dir = appCopy('shards');
		const log = join(TMP, 'shards.log');
		const env = envWith({ FAKE_CSSDIFF_FINDINGS: '1', FAKE_CSSDIFF_LOG: log });
		writeFileSync(log, '');
		const one = await runCheck(config(dir, { cssdiff: { jobs: 1, shards: 1 } }), { dir, cache: false, env });
		assert.equal(calls(log).filter((a) => a[0] === 'layout' && !a.includes('zoom-blocked')).length, 2);
		writeFileSync(log, '');
		const many = await runCheck(config(dir, { cssdiff: { jobs: 1, shards: 3 } }), { dir, cache: false, env });
		assert.equal(calls(log).filter((a) => a[0] === 'layout' && a.includes('--device')).length, 3, 'phone: 4 pages in 3 shards');
		for (const s of ['layout:phone', 'layout:desktop']) {
			assert.deepEqual(keys(stage(many, s)), keys(stage(one, s)), s);
			assert.equal(stage(many, s).status, stage(one, s).status, s);
		}
	});

	test('one layout call per viewport with cssdiff\'s own --jobs by default; "jobs" switches to shards of that many jobs each', async () => {
		const dir = appCopy('jobs');
		const log = join(TMP, 'jobs.log');
		writeFileSync(log, '');
		await runCheck(config(dir), { dir, cache: false, env: envWith({ FAKE_CSSDIFF_LOG: log }) });
		const plain = calls(log).filter((a) => a[0] === 'layout' && !a.includes('zoom-blocked'));
		assert.equal(plain.length, 2);
		assert.ok(plain.every((a) => !a.includes('--jobs')));
		writeFileSync(log, '');
		await runCheck(config(dir, { cssdiff: { jobs: 1 } }), { dir, cache: false, env: envWith({ FAKE_CSSDIFF_LOG: log }) });
		const sharded = calls(log).filter((a) => a[0] === 'layout' && !a.includes('zoom-blocked'));
		assert.ok(sharded.length > 2, 'more than one call per viewport');
		assert.ok(sharded.every((a) => a.slice(2, 4).join(' ') === '--jobs 1'));
	});
});

describe('tsumikit-check: --entries', () => {
	test('checks only the selected entries; the baseline is compared on full runs and never written from a subset', async () => {
		const dir = appCopy('entries');
		const cfg = config(dir, { baseline: './baseline.json' });
		const env = envWith({ FAKE_CSSDIFF_FINDINGS: '1' });
		assert.equal(updateBaseline(await runCheck(cfg, { dir, env })).ok, true);
		const subset = await runCheck(cfg, { dir, env, entries: ['sing*'] });
		assert.deepEqual(subset.baseline.scope.pages, ['phone/single.dark.html', 'phone/single.light.html']);
		assert.equal(stage(subset, 'layout:desktop').status, 'skipped');
		assert.equal(stage(subset, 'baseline').status, 'skipped');
		assert.match(stage(subset, 'baseline').summary, /--entries checks part of the manifest/);
		assert.match(updateBaseline(subset).message, /a baseline is written from full runs only/);
		const full = await runCheck(cfg, { dir, env });
		assert.equal(stage(full, 'baseline').status, 'pass', 'the filtered run kept the other entries\' pages and cache');
	});

	test('the CLI refuses --entries with --update-baseline and with --pushed', () => {
		for (const flag of ['--update-baseline', '--pushed']) {
			const r = spawnSync(process.execPath, [CLI, '--entries', 'a', flag], { encoding: 'utf8' });
			assert.equal(r.status, 2);
			assert.match(r.stderr, new RegExp(`--entries checks part of the manifest; ${flag} needs a full run`));
		}
	});

	test('entry globs: * matches any run of characters, dots are literal', () => {
		const only = /** @type {(id: string) => boolean} */ (entryFilter(['atoms.Button.*', 'route.index']));
		assert.deepEqual(['atoms.Button.01', 'atoms.Buttons.01', 'atomsXButton.01', 'route.index', 'route.indexes'].map(only), [true, false, false, true, false]);
		assert.equal(entryFilter([]), undefined);
	});
});

describe('tsumikit-check: lint profile', () => {
	test('the lint config\'s per-file exemptions are passed, recorded in the scope, and a new one checks less', async () => {
		const dir = appCopy('lint-profile');
		mkdirSync(join(dir, 'lint'), { recursive: true });
		cpSync(join(FIX, 'lint-bad/Bad.svelte'), join(dir, 'lint/Bad.svelte'));
		writeFileSync(join(dir, 'lint.json'), '{}\n');
		const cfg = config(dir, { baseline: './baseline.json', lint: { paths: ['./lint'], config: './lint.json' } });
		const strict = await runCheck(cfg, { dir, env: envWith() });
		assert.ok(stage(strict, 'lint').findings.some((f) => f.rule === 'no-raw-control'));
		assert.equal(updateBaseline(strict).ok, true);
		writeFileSync(join(dir, 'lint.json'), JSON.stringify({ overrides: [{ files: ['lint/Bad.svelte'], disable: ['no-raw-control'], reason: 'test' }] }));
		const lax = await runCheck(cfg, { dir, env: envWith() });
		assert.ok(!stage(lax, 'lint').findings.some((f) => f.rule === 'no-raw-control'));
		assert.deepEqual(lax.baseline.scope.lintExempt, ['no-raw-control lint/Bad.svelte']);
		assert.ok(stage(lax, 'baseline').findings.some((f) => f.rule === 'checks-less' && /newly skipped for whole files: no-raw-control lint\/Bad\.svelte/.test(f.message)));
		assert.ok(Object.keys(lax.inputs.files).includes('lint.json'), 'the lint config is an input of the run');
	});
});

describe('cssdiff shards', () => {
	test('pages split into groups of about the same size, the same way every time', () => {
		const size = (/** @type {string} */ p) => Number(p.slice(1));
		const pages = ['p9', 'p1', 'p5', 'p4', 'p3', 'p7'];
		const a = shard(pages, 3, size);
		assert.deepEqual(a, shard([...pages].reverse(), 3, size));
		const weights = a.map((g) => g.reduce((n, p) => n + size(p), 0));
		assert.ok(Math.max(...weights) - Math.min(...weights) <= 3, JSON.stringify(weights));
		assert.deepEqual(a.flat().sort(), [...pages].sort());
		assert.deepEqual(shard(['a', 'b'], 8, () => 1), [['a'], ['b']]);
	});

	test('the exit code a shard must give follows its error findings, --fail-on and the coverage requirement', () => {
		const err = (/** @type {string} */ rule) => ({ findings: [{ rule, severity: 'error' }] });
		assert.equal(layoutCode([{ findings: [{ rule: 'contrast', severity: 'warning' }] }], [], undefined), 0);
		assert.equal(layoutCode([err('contrast')], [], undefined), 1);
		assert.equal(layoutCode([err('contrast')], ['overflow'], undefined), 0);
		assert.equal(layoutCode([{ findings: [], coverage: [{ checked: 4, verified: 3 }] }], [], 100), 1);
		assert.equal(layoutCode([{ findings: [], coverage: [{ checked: 4, verified: 4 }] }], [], 100), 0);
	});
});

describe('kit default constraints', () => {
	test('labels may end in an ellipsis; a kit button is checked through its label element, other buttons whole; cards, links and gauges are not labels', async () => {
		const { JSDOM } = await import('jsdom');
		const single = JSON.parse(readFileSync(DEFAULT_CONSTRAINTS, 'utf8')).constraints['single-line'];
		assert.ok(single.every((/** @type {{ truncate?: boolean }} */ c) => c.truncate === true));
		const doc = new JSDOM(
			'<nav><a href="/">Home</a><button data-tsu="Button" class="btn btn-stacked"><span class="btn-stack-label">Slot</span></button></nav>' +
				'<button data-tsu="Card">Card</button><div role="button" data-tsu="Card">Tile</div>' +
				'<button data-tsu="Button"><span class="btn-label">Save</span><span class="btn-count">3</span></button>' +
				'<button data-tsu="OptionButton"><span class="opt-label">Plan</span><span class="description">Two rows by design</span></button>' +
				'<button data-tsu="Link">More</button><button data-tsu="Gauge"></button><button>Raw</button><div role="button">Menu</div>' +
				'<button data-tsu="Button" class="btn-chip">Chip</button>'
		).window.document;
		const matched = single.flatMap((/** @type {{ name: string, scope?: string, selector: string }} */ c) =>
			[...doc.querySelectorAll(c.scope ?? 'html')].flatMap((scope) => [...scope.querySelectorAll(c.selector)].map((el) => `${c.name}: ${el.textContent}`))
		);
		assert.deepEqual(matched, ['nav label: Home', 'button label: Slot', 'button label: Save', 'button label: Plan', 'button label: Raw', 'button label: Menu', 'button label: Chip']);
	});
});

describe('tsumikit-check: text blocks cssdiff skips', () => {
	/** @param {string} dir @param {number} n */
	const skipping = (dir, n) =>
		writeFileSync(
			join(dir, 'views/Album.svelte'),
			readFileSync(join(FIX, 'views/Album.svelte'), 'utf8').replace(
				'<ul>',
				`${Array.from({ length: n }, (_, i) => `<p style="text-wrap: pretty">Note ${i}</p>`).join('')}<ul>`
			)
		);

	test('skipped blocks show in the summary; a page over the allowed share fails, a looser config passes but still reports them', async () => {
		const dir = appCopy('skipped');
		skipping(dir, 1);
		const strict = await runCheck(config(dir), { dir, cache: false, env: envWith() });
		const phone = stage(strict, 'layout:phone');
		assert.equal(phone.status, 'fail');
		assert.match(phone.summary, /4 text blocks skipped \(not checked\) on 4 pages: text-wrap: pretty 4/);
		const f = phone.findings.filter((x) => x.rule === 'skipped');
		assert.equal(f.length, 4);
		assert.match(f[0].message, /^1 of \d+ text blocks skipped \(\d+%, max 5%\): text-wrap: pretty 1; cssdiff checks no rule on them$/);
		const loose = await runCheck(config(dir, { cssdiff: { maxSkippedShare: 50 } }), { dir, cache: false, env: envWith() });
		assert.equal(stage(loose, 'layout:phone').status, 'pass');
		assert.match(stage(loose, 'layout:phone').summary, /4 text blocks skipped/);
		assert.deepEqual(loose.baseline.scope.skipped, {
			'desktop/album.dark.html': 1, 'desktop/album.light.html': 1, 'phone/album.dark.html': 1, 'phone/album.light.html': 1,
			'phone/single.dark.html': 1, 'phone/single.light.html': 1
		});
	});

	test('the baseline records skipped blocks: more of them, or a higher allowed share, is checking less', async () => {
		const dir = appCopy('skipped-baseline');
		skipping(dir, 1);
		const cfg = config(dir, { baseline: './baseline.json', cssdiff: { maxSkippedShare: 50 } });
		assert.equal(updateBaseline(await runCheck(cfg, { dir, env: envWith() })).ok, true);
		skipping(dir, 2);
		const more = await runCheck(cfg, { dir, env: envWith() });
		assert.ok(stage(more, 'baseline').findings.some((x) => x.rule === 'checks-less' && /more text blocks skipped by cssdiff \(not checked\) on 6 pages: desktop\/album\.dark\.html 1 → 2/.test(x.message)));
		skipping(dir, 1);
		const looser = await runCheck(config(dir, { baseline: './baseline.json', cssdiff: { maxSkippedShare: 80 } }), { dir, env: envWith() });
		assert.ok(stage(looser, 'baseline').findings.some((x) => x.rule === 'checks-less' && /allowed share of skipped text blocks raised from 50% to 80%/.test(x.message)));
	});

	test('a baseline written before skipped blocks were recorded is not compared on them', () => {
		const old = { lintRules: null, lintPaths: [], pages: ['phone/a.dark.html'], widths: '320', stress: [], failOn: [], constraints: [], contrastExceptions: [], requireContrastCoverage: null, tokens: /** @type {false} */ (false) };
		assert.deepEqual(scopeDrops(old, { ...old, skipped: { 'phone/a.dark.html': 3 }, maxSkippedShare: 5 }), []);
	});

	test('text blocks are the elements with text of their own, outside the head', () => {
		assert.equal(textBlocks('<html><head><title>T</title><style>p{}</style></head><body><p>a <b>b</b></p><div> <span> </span></div><h1>c</h1></body></html>'), 3);
	});
});
