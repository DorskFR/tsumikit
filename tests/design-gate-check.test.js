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
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-check-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

/** @param {Record<string, string>} extra */
const envWith = (extra) => {
	const env = { ...process.env };
	for (const k of ['CSSDIFF_BIN', 'FAKE_CSSDIFF_FINDINGS', 'FAKE_CSSDIFF_VERSION']) delete env[k];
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
		const r = await runCheck(config(), { dir: FIX, env: envWith({ PATH: join(TMP, 'empty-path') }) });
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
		const r = await runCheck(config(), { dir: FIX, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_VERSION: '0.13.9' }) });
		assert.equal(r.ok, false);
		assert.match(String(r.stages.find((s) => s.stage === 'cssdiff')?.summary), /cssdiff 0\.13\.9 at .* is older than the required/);
		assert.equal(statuses(r)['layout:phone'], 'blocked');
	});

	test('a cssdiff that crashes is an error, not a pass', async () => {
		const r = await runCheck(config(), { dir: FIX, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_GARBAGE: '1' }) });
		assert.equal(statuses(r)['layout:phone'], 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:phone')?.summary), /cssdiff produced no result \(exit 2\): cssdiff: panicked/);
	});

	test('a cssdiff that checks fewer pages than were rendered is an error', async () => {
		const r = await runCheck(config(), { dir: FIX, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_DROP: '1' }) });
		assert.equal(statuses(r)['layout:phone'], 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:phone')?.summary), /cssdiff checked 3 of 4 pages/);
	});

	test('a stage that runs past the timeout is an error', async () => {
		const r = await runCheck(config({ timeout: 1 }), { dir: FIX, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_SLEEP: '5000' }) });
		assert.equal(statuses(r)['layout:phone'], 'error');
		assert.match(String(r.stages.find((s) => s.stage === 'layout:phone')?.summary), /cssdiff timed out after 1s/);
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

	test('passes the configured flags to cssdiff', async () => {
		const log = join(TMP, 'args.log');
		writeFileSync(log, '');
		const r = await runCheck(
			config({
				widths: '360..1280:40',
				cssdiff: {
					config: './cssdiff.json',
					baseline: { phone: './phone.baseline.json', desktop: './desktop.baseline.json', tokens: './tokens.baseline.json' },
					requireContrastCoverage: 90,
					scale: './scale.json'
				}
			}),
			{ dir: FIX, env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_LOG: log }) }
		);
		assert.equal(r.ok, true, JSON.stringify(r.stages.filter((s) => s.status !== 'pass')));
		const calls = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((a) => a[0] !== '--version');
		const phone = calls.find((a) => a.includes('--device'));
		const desktop = calls.find((a) => a.includes('--widths'));
		const tokens = calls.find((a) => a[0] === 'tokens');
		const p = (/** @type {string} */ f) => join(FIX, f);
		assert.deepEqual(phone, ['layout', '--json', '--device', 'mobile', '--config', p('cssdiff.json'), '--require-contrast-coverage', '90', '--baseline', p('phone.baseline.json'), join(TMP, 'out/phone')]);
		assert.deepEqual(desktop, ['layout', '--json', '--widths', '360..1280:40', '--config', p('cssdiff.json'), '--require-contrast-coverage', '90', '--baseline', p('desktop.baseline.json'), join(TMP, 'out/desktop')]);
		assert.deepEqual(tokens, ['tokens', '--json', '--scale', p('scale.json'), '--baseline', p('tokens.baseline.json'), join(TMP, 'out')]);
	});

	test('the CLI exits 1 when a stage fails and 0 when every stage passes', () => {
		const cfg = join(TMP, 'check.config.mjs');
		writeFileSync(cfg, `export default ${JSON.stringify(config({ manifest: join(FIX, 'manifest-good.mjs'), lint: { paths: [join(FIX, 'views')] } }))};\n`);
		const cli = join(REPO, 'gate/check-cli.mjs');
		const clean = spawnSync(process.execPath, [cli, '--config', cfg], { env: envWith({ CSSDIFF_BIN: FAKE }), encoding: 'utf8' });
		assert.equal(clean.status, 0, clean.stdout + clean.stderr);
		assert.match(clean.stdout, /design gate passed/);
		const dirty = spawnSync(process.execPath, [cli, '--config', cfg], { env: envWith({ CSSDIFF_BIN: FAKE, FAKE_CSSDIFF_FINDINGS: '1' }), encoding: 'utf8' });
		assert.equal(dirty.status, 1);
		assert.match(dirty.stdout, /FAIL {4}layout:phone/);
		assert.match(dirty.stdout, /contrast {9}phone\/album\.dark\.html html > body > main > p {2}1\.94:1, needs 4\.5:1 {2}390–844px/);
		const missing = spawnSync(process.execPath, [cli, '--config', cfg, '--json'], { env: envWith({ PATH: join(TMP, 'empty-path') }), encoding: 'utf8' });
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
		const r = await runCheck(config({ out: join(TMP, 'out-real') }), { dir: FIX });
		for (const s of r.stages) assert.notEqual(s.status, 'error', `${s.stage}: ${s.summary}`);
		assert.equal(statuses(r).render, 'pass');
	});
});
