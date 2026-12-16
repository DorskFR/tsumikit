import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findCssdiff, MIN_CSSDIFF, readLayout, readTokens, runCheck, versionAtLeast } from '../gate/check.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
/** The fake cssdiff changes behaviour through env variables between runs; a real one only through its version. */
const FRESH = { cssdiff: false };
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-check-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

/** @param {Record<string, string>} extra */
const envWith = (extra) => {
	const env = { ...process.env };
	for (const k of Object.keys(env)) if (k === 'CSSDIFF_BIN' || k.startsWith('FAKE_CSSDIFF')) delete env[k];
	return { ...env, ...extra };
};

/** @param {Partial<import('../gate/check.mjs').CheckConfig>} over */
const config = (over = {}) => ({
	manifest: './manifest-good.mjs',
	out: join(TMP, 'out'),
	lint: { paths: ['./views'] },
	...over
});

/** @param {Awaited<ReturnType<typeof runCheck>>} r */
const statuses = (r) => Object.fromEntries(r.stages.map((s) => [s.stage, s.status]));

describe('tsumikit-check: fails closed', () => {
	test('no cssdiff on PATH: the tool stage errors with install steps, cssdiff stages are blocked, lint and render still run', async () => {
		const r = await runCheck(config(), { dir: FIX, cache: FRESH, env: envWith({ PATH: join(TMP, 'empty-path') }) });
		assert.equal(r.ok, false);
		assert.deepEqual(statuses(r), {
			lint: 'pass',
			cssdiff: 'error',
			render: 'pass',
			'layout:phone': 'blocked',
			'layout:desktop': 'blocked',
			tokens: 'blocked'
		});
		const tool = r.stages.find((s) => s.stage === 'cssdiff');
		assert.match(String(tool?.summary), new RegExp(`cssdiff ${MIN_CSSDIFF.replace(/\./g, '\\.')} or newer is required and was not found on PATH`));
		assert.match(String(tool?.summary), /curl -fsSL .*releases\/latest\/download\/cssdiff-/);
	});

	test('CSSDIFF_BIN pointing at nothing fails', async () => {
		const found = await findCssdiff(envWith({ CSSDIFF_BIN: join(TMP, 'nope') }));
		assert.equal(found.ok, false);
		assert.match(/** @type {{ message: string }} */ (found).message, /CSSDIFF_BIN points at .*nope, which does not exist/);
	});

	test('a cssdiff older than the minimum fails', async () => {
		const r = await runCheck(config(), { dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_VERSION: '0.13.9' }) });
		assert.equal(r.ok, false);
		assert.match(String(r.stages.find((s) => s.stage === 'cssdiff')?.summary), /cssdiff 0\.13\.9 at .* is older than the required/);
		assert.equal(statuses(r)['layout:phone'], 'blocked');
	});

	test('a cssdiff that crashes is an error, not a pass', async () => {
		const r = await runCheck(config(), { dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_GARBAGE: '1' }) });
		assert.equal(statuses(r)['layout:phone'], 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:phone')?.summary), /cssdiff produced no result \(exit 2\): cssdiff: panicked/);
	});

	test('a cssdiff that checks fewer pages than were rendered is an error', async () => {
		const r = await runCheck(config(), { dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_DROP: '1' }) });
		assert.equal(statuses(r)['layout:phone'], 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:phone')?.summary), /cssdiff checked 3 of 4 pages/);
	});

	test('a stage that runs past the timeout is an error; the timeout grows with the pages and widths a call checks', async () => {
		const r = await runCheck(config({ timeout: 1 }), { dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_SLEEP: '5000' }) });
		assert.equal(statuses(r)['layout:phone'], 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:phone')?.summary), /cssdiff timed out after 1\.4s/, '1 s + 4 pages x 2 viewports x 50 ms');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:desktop')?.summary), /cssdiff timed out after 2\.3s/, '1 s + 2 pages x 13 widths x 50 ms');
	});

	test('a manifest where nothing renders blocks every cssdiff stage', async () => {
		const r = await runCheck(config({ manifest: './manifest-font.mjs', out: join(TMP, 'out-font') }), {
			dir: FIX,
			env: envWith({ CSSDIFF_BIN: FAKE })
		});
		assert.deepEqual(
			[statuses(r).render, statuses(r)['layout:phone'], statuses(r)['layout:desktop'], statuses(r).tokens],
			['fail', 'blocked', 'blocked', 'blocked']
		);
	});
});

describe('tsumikit-check: one run reports every stage', () => {
	test('a lint problem, a render failure and cssdiff findings all appear in one run', async () => {
		const r = await runCheck(config({ manifest: './manifest-bad.mjs', out: join(TMP, 'out-bad'), lint: { paths: ['./lint-bad'] } }), {
			dir: FIX,
			env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_FINDINGS: '1' })
		});
		assert.equal(r.ok, false);
		assert.deepEqual(statuses(r), {
			lint: 'fail',
			cssdiff: 'pass',
			render: 'fail',
			'layout:phone': 'fail',
			'layout:desktop': 'fail',
			tokens: 'fail'
		});
		const all = r.stages.flatMap((s) => s.findings);
		assert.ok(all.some((f) => f.stage === 'lint' && f.rule === 'no-raw-control' && f.file?.endsWith('lint-bad/Bad.svelte') && f.line === 1));
		assert.ok(all.some((f) => f.stage === 'render' && f.entry === 'busy' && /busy in a loaded state/.test(f.message)));
		assert.ok(all.some((f) => f.stage === 'layout:phone' && f.rule === 'contrast' && f.entry === 'busy-loading' && f.widths === '390–844px'));
		assert.ok(all.some((f) => f.stage === 'tokens' && f.rule === 'spacing:off-scale'));
	});

	test('passes the configured flags to cssdiff, with the kit constraints merged with the consumer file', async () => {
		const log = join(TMP, 'args.log');
		writeFileSync(log, '');
		const r = await runCheck(
			config({
				widths: '360..1280:40',
				cssdiff: { config: './constraints.json', requireContrastCoverage: 90, stress: ['long'], scale: './scale.json' }
			}),
			{ dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_LOG: log }) }
		);
		assert.equal(r.ok, true, JSON.stringify(r.stages.filter((s) => s.status !== 'pass')));
		const calls = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((a) => a[0] !== '--version');
		const phone = calls.find((a) => a.includes('--device'));
		const desktop = calls.find((a) => a.includes('--widths'));
		const tokens = calls.find((a) => a[0] === 'tokens');
		const merged = join(TMP, 'out/constraints.json');
		const shard = (/** @type {string[]} */ a, /** @type {string} */ vp) => [...a.slice(0, -1), a.at(-1)?.replace(new RegExp(`/\\d+/${vp}$`), `/N/${vp}`)];
		assert.deepEqual(shard(/** @type {string[]} */ (phone), 'phone'), [
			'layout', '--json', '--device', 'mobile', '--config', merged, '--require-contrast-coverage', '90', '--stress', 'long',
			join(TMP, 'out/.cssdiff-work/layout-phone/N/phone')
		]);
		assert.deepEqual(shard(/** @type {string[]} */ (desktop), 'desktop').with(3, String(desktop?.[3]).replace(/\/\d+\.census\.json$/, '/N.census.json')), [
			'layout', '--json', '--tokens-out', join(TMP, 'out/.cssdiff-work/layout-desktop/N.census.json'), '--widths', '360..1280:40', '--config', merged, '--require-contrast-coverage', '90', '--stress', 'long',
			join(TMP, 'out/.cssdiff-work/layout-desktop/N/desktop')
		]);
		assert.deepEqual(tokens, ['tokens', '--json', '--scale', join(FIX, 'scale.json'), '--census', join(TMP, 'out/.cssdiff-work/tokens/census.json')]);
		const constraints = JSON.parse(readFileSync(merged, 'utf8')).constraints;
		assert.deepEqual(constraints['action-rows'], [{ name: 'page actions', scope: 'main', max: 1 }]);
		assert.ok(constraints['repeated-actions'].some((/** @type {{ name: string }} */ c) => c.name === 'page actions'));
	});

	test('a constraints file cssdiff would reject blocks the layout stages', async () => {
		const bad = join(TMP, 'bad-constraints.json');
		writeFileSync(bad, JSON.stringify({ constraints: { 'action-rows': [{ name: 'x', scope: 'main', max: 1 }] }, extra: true }));
		const r = await runCheck(config({ cssdiff: { config: bad } }), { dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE }) });
		assert.equal(statuses(r).constraints, 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'constraints')?.summary), /unknown key extra/);
		assert.deepEqual([statuses(r)['layout:phone'], statuses(r)['layout:desktop']], ['blocked', 'blocked']);
	});

	test('contrast coverage under the requirement fails, and a cssdiff that reports none is a finding', async () => {
		const r = await runCheck(config({ cssdiff: { requireContrastCoverage: 100 } }), { dir: FIX, cache: FRESH, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_UNVERIFIED: '1' }) });
		assert.equal(statuses(r)['layout:phone'], 'fail');
		const f = r.stages.find((s) => s.stage === 'layout:phone')?.findings.find((x) => x.rule === 'contrast-coverage');
		assert.match(String(f?.message), /^compact: \d+ of \d+ texts verified \([\d.]+%\), needs 100%$/);
		const recorded = readFileSync(join(FIX, 'cssdiff-layout.json'), 'utf8');
		const real = readLayout('layout:phone', 'phone', { code: 1, stdout: recorded, stderr: '', timedOut: false }, 4, 1000, 100);
		assert.equal(real.status, 'fail');
		assert.ok(real.findings.some((x) => x.rule === 'contrast-coverage' && x.message === 'compact: 2 of 5 texts verified (40.0%), needs 100%' && x.measure === 60));
		const exit0 = readLayout('layout:phone', 'phone', { code: 0, stdout: recorded, stderr: '', timedOut: false }, 4, 1000, 100);
		assert.equal(exit0.status, 'error', 'cssdiff passing a run under the coverage requirement is not trusted');
		const json = JSON.parse(recorded);
		for (const page of json.pages) delete page.coverage;
		const none = readLayout('layout:phone', 'phone', { code: 0, stdout: JSON.stringify(json), stderr: '', timedOut: false }, 4, 1000, 100);
		assert.ok(none.findings.some((x) => x.rule === 'contrast-coverage' && /reported no contrast coverage/.test(x.message)));
	});

	test('the CLI exits 1 when a stage fails and 0 when every stage passes', () => {
		const cfg = join(TMP, 'check.config.mjs');
		writeFileSync(cfg, `export default ${JSON.stringify(config({ manifest: join(FIX, 'manifest-good.mjs'), lint: { paths: [join(FIX, 'views')] } }))};\n`);
		const cli = join(REPO, 'gate/check-cli.mjs');
		const clean = spawnSync(process.execPath, [cli, '--config', cfg, '--no-cache'], { env: envWith({ CSSDIFF_BIN: FAKE }), encoding: 'utf8' });
		assert.equal(clean.status, 0, clean.stdout + clean.stderr);
		assert.match(clean.stdout, /design gate passed/);
		const dirty = spawnSync(process.execPath, [cli, '--config', cfg, '--no-cache'], { env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_FINDINGS: '1' }), encoding: 'utf8' });
		assert.equal(dirty.status, 1);
		assert.match(dirty.stdout, /FAIL {4}layout:phone/);
		assert.match(dirty.stdout, /contrast {9}phone\/album\.dark\.html html > body > main > p {2}1\.94:1, needs 4\.5:1 {2}390–844px/);
		const missing = spawnSync(process.execPath, [cli, '--config', cfg, '--no-cache', '--json'], { env: envWith({ PATH: join(TMP, 'empty-path') }), encoding: 'utf8' });
		assert.equal(missing.status, 1);
		assert.equal(JSON.parse(missing.stdout).ok, false);
	});
});

describe('reading cssdiff output', () => {
	test('layout JSON recorded from cssdiff 0.13: findings carry entry, theme and widths', () => {
		const stdout = readFileSync(join(FIX, 'cssdiff-layout.json'), 'utf8');
		const r = readLayout('layout:phone', 'phone', { code: 0, stdout, stderr: '', timedOut: false }, 4, 1000);
		assert.equal(r.status, 'pass');
		const f = r.findings[0];
		assert.deepEqual([f.rule, f.severity, f.entry, f.theme, f.widths], ['contrast', 'unverified', 'album', 'dark', '390–844px']);
		assert.equal(readLayout('layout:phone', 'phone', { code: 0, stdout, stderr: '', timedOut: false }, 5, 1000).status, 'error');
	});
	test('tokens JSON recorded from cssdiff 0.13: off-scale values fail', () => {
		const stdout = readFileSync(join(FIX, 'cssdiff-tokens.json'), 'utf8');
		const r = readTokens({ code: 1, stdout, stderr: '', timedOut: false }, 6, 1000);
		assert.equal(r.status, 'fail');
		assert.ok(r.findings.some((f) => f.rule === 'spacing:off-scale' && f.severity === 'error' && f.entry && f.theme));
	});
	test('version comparison', () => {
		assert.ok(versionAtLeast('0.14.0', '0.14.0'));
		assert.ok(versionAtLeast('0.15.2', '0.14.9'));
		assert.ok(versionAtLeast('1.0.0', '0.99.0'));
		assert.ok(!versionAtLeast('0.13.9', '0.14.0'));
	});
});

describe('tsumikit-check: real cssdiff', () => {
	test('smoke run on the fixture app', async (t) => {
		const found = await findCssdiff();
		if (!found.ok) {
			t.skip(`no cssdiff >= ${MIN_CSSDIFF} on PATH or CSSDIFF_BIN`);
			return;
		}
		const r = await runCheck(config({ out: join(TMP, 'out-real') }), { dir: FIX, cache: FRESH });
		for (const s of r.stages) assert.notEqual(s.status, 'error', `${s.stage}: ${s.summary}`);
		assert.equal(statuses(r).render, 'pass');
	});
});
