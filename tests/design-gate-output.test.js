import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { failReasons } from '../gate/check.mjs';
import { LOCK_FILE, lockOut, OutDirBusy } from '../gate/lock.mjs';
import { renderOnce } from './helpers/design-gate.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
const CLI = join(REPO, 'gate/check-cli.mjs');
const RENDER_CLI = join(REPO, 'gate/render-cli.mjs');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-output-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
const RENDERED = await renderOnce(join(FIX, 'manifest-good.mjs'), join(TMP, 'rendered'));

/** @param {Record<string, string>} extra */
const envWith = (extra = {}) => {
	const env = { ...process.env };
	for (const k of Object.keys(env)) if (k === 'CSSDIFF_BIN' || k.startsWith('FAKE_CSSDIFF')) delete env[k];
	return { ...env, CSSDIFF_BIN: FAKE, ...extra };
};

/** @param {string} name @param {Record<string, unknown>} over */
function configFile(name, over = {}) {
	const file = join(TMP, `${name}.config.mjs`);
	const config = { manifest: join(FIX, 'manifest-good.mjs'), out: join(TMP, `out-${name}`), lint: { paths: [join(FIX, 'views')] }, ...over };
	writeFileSync(file, `export default ${JSON.stringify(config)};\n`);
	return file;
}

/** configFile with the pages already rendered. @param {string} name @param {Record<string, unknown>} [over] */
function renderedConfig(name, over) {
	cpSync(RENDERED, join(TMP, `out-${name}`), { recursive: true });
	return configFile(name, over);
}

/** @param {string} config @param {Record<string, string>} env @param {string} [pipe] a shell command stdout is piped into */
function cli(config, env, pipe) {
	const cmd = `${JSON.stringify(process.execPath)} ${JSON.stringify(CLI)} --config ${JSON.stringify(config)} --json${pipe ? ` | ${pipe}` : ''}`;
	return spawnSync('sh', ['-c', cmd], { env: envWith(env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

describe('tsumikit-check --json: a complete report on stdout, nothing else', () => {
	test('a report far bigger than a pipe buffer arrives whole through a slow pipe', () => {
		const r = cli(renderedConfig('big'), { FAKE_CSSDIFF_NOISE: '400' }, '(sleep 1; cat)');
		assert.ok(r.stdout.length > 4 * 65536, `report is ${r.stdout.length} bytes`);
		const report = JSON.parse(r.stdout);
		assert.equal(report.ok, true, r.stderr);
		assert.ok(report.stages.find((/** @type {any} */ s) => s.stage === 'layout:phone').findings.length >= 1600);
	});

	test('a reader that stops early does not crash the check', () => {
		const r = cli(renderedConfig('head'), { FAKE_CSSDIFF_NOISE: '400' }, 'head -c 1000 > /dev/null; echo done');
		assert.equal(r.stdout.trim(), 'done');
		assert.doesNotMatch(r.stderr, /EPIPE|Unhandled|Error:/);
	});

	test('logs of the render, a Vite plugin and a fixture go to stderr; stdout parses as one JSON document', () => {
		const r = cli(configFile('logs', { manifest: join(FIX, 'manifest-logs.mjs') }), {});
		assert.doesNotMatch(r.stdout, /paraglide|fixture: loading|chatty/);
		const report = JSON.parse(r.stdout);
		assert.equal(report.ok, true, r.stderr);
		assert.match(r.stderr, /\[paraglide\] Compiling messages/);
		assert.match(r.stderr, /\[paraglide\] Compilation complete/);
		assert.match(r.stderr, /fixture: loading album/);
		assert.match(r.stderr, /^design gate passed in /m);
	});
});

describe('tsumikit-check: a failed run names why', () => {
	test('contrast coverage under the requirement is named on the stage line and the summary, not "0 errors"', () => {
		const config = renderedConfig('coverage', { cssdiff: { requireContrastCoverage: 100 } });
		const r = spawnSync(process.execPath, [CLI, '--config', config, '--no-cache'], { env: envWith({ FAKE_CSSDIFF_UNVERIFIED: '1' }), encoding: 'utf8' });
		assert.equal(r.status, 1);
		assert.match(r.stdout, /FAIL {4}layout:phone {3}0 errors, 0 warnings on 4 pages; contrast coverage under 100% on 4 pages/);
		const last = r.stdout.trim().split('\n').at(-1) ?? '';
		assert.match(last, /^design gate failed: layout:phone: contrast coverage under 100% on 4 pages \| layout:desktop: contrast coverage under 100% on 2 pages in /);
		const json = cli(config, { FAKE_CSSDIFF_UNVERIFIED: '1' });
		assert.deepEqual(JSON.parse(json.stdout).reasons, ['layout:phone: contrast coverage under 100% on 4 pages', 'layout:desktop: contrast coverage under 100% on 2 pages']);
	});

	test('every kind of failure has a reason', () => {
		/** @type {(stage: string, status: any, findings?: any[], summary?: string) => import('../gate/check.mjs').StageResult} */
		const s = (stage, status, findings = [], summary = 'x') => ({ stage, status, summary, findings, ms: 0 });
		const e = (/** @type {Record<string, unknown>} */ f) => ({ stage: 'x', severity: 'error', message: '', ...f });
		const reasons = failReasons([
			s('lint', 'pass'),
			s('cssdiff', 'error', [], 'cssdiff 0.15.0 at /bin/cssdiff is older than the required 0.24.0.\nInstall it'),
			s('render', 'fail', [e({ rule: 'render', entry: 'a' }), e({ rule: 'render', entry: 'b' })]),
			s('layout:phone', 'fail', [
				e({ rule: 'contrast', page: 'phone/a.dark.html', baseline: 'new' }),
				e({ rule: 'contrast', page: 'phone/a.dark.html', baseline: 'known' }),
				e({ rule: 'skipped', page: 'phone/a.dark.html' }),
				e({ rule: 'contrast-coverage', page: 'phone/b.dark.html', message: 'compact: 1 of 2 texts verified (50.0%), needs 90%' })
			]),
			s('layout:desktop', 'blocked', [], 'the render did not finish'),
			s('tokens', 'fail', [e({ rule: 'data-allowance', page: 'phone/a.dark.html' })]),
			s('baseline', 'fail', [
				e({ rule: 'checks-less', message: 'desktop/a widths 320,1440 narrowed to 1440' }),
				e({ rule: 'fixed', message: 'gone' }),
				e({ rule: 'improved', message: 'better' })
			])
		]);
		assert.deepEqual(reasons, [
			'cssdiff error: cssdiff 0.15.0 at /bin/cssdiff is older than the required 0.24.0.',
			'render: 2 entries failed to render',
			'layout:phone: 1 contrast (1 new, 0 worse than the baseline), too many text blocks skipped on 1 page, contrast coverage under 90% on 1 page',
			'layout:desktop blocked: the render did not finish',
			'tokens: 1 data-allowance',
			'baseline: checks less than the baseline: desktop/a widths 320,1440 narrowed to 1440, 1 recorded finding fixed, prune with --update-baseline, 1 recorded finding improved, record with --update-baseline'
		]);
	});
});

describe('tsumikit-check: runs sharing an output directory', () => {
	/** @param {string} config @returns {Promise<{ code: number | null, stdout: string, stderr: string }>} */
	const start = (config) =>
		new Promise((done) => {
			const child = spawn(process.execPath, [CLI, '--config', config, '--json'], { env: envWith() });
			let stdout = '';
			let stderr = '';
			child.stdout.on('data', (d) => (stdout += d));
			child.stderr.on('data', (d) => (stderr += d));
			child.on('close', (code) => done({ code, stdout, stderr }));
		});

	test('two runs at once both complete with the same result: the second waits for the first', async () => {
		const config = configFile('shared');
		const [a, b] = await Promise.all([start(config), start(config)]);
		for (const r of [a, b]) assert.equal(r.code, 0, r.stderr);
		const pick = (/** @type {string} */ s) => {
			const j = JSON.parse(s);
			return { ok: j.ok, digest: j.inputs.digest, stages: j.stages.map((/** @type {any} */ x) => [x.stage, x.status, x.findings]) };
		};
		assert.deepEqual(pick(a.stdout), pick(b.stdout));
		assert.match(a.stderr + b.stderr, /waiting for the tsumikit-check run \(pid \d+, since [^)]+\) using /);
		assert.equal(existsSync(join(TMP, 'out-shared', LOCK_FILE)), false);
	});

	test('a lock left by a run that died is taken over', async () => {
		const config = renderedConfig('stale');
		const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout;
		mkdirSync(join(TMP, 'out-stale'), { recursive: true });
		writeFileSync(join(TMP, 'out-stale', LOCK_FILE), JSON.stringify({ pid: Number(dead), token: 'x', since: '2026-01-01T00:00:00.000Z' }));
		const r = await start(config);
		assert.equal(r.code, 0, r.stderr);
		assert.doesNotMatch(r.stderr, /waiting/);
	});

	/** @param {string} dir */
	const holdLock = (dir) => {
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, LOCK_FILE), JSON.stringify({ pid: process.pid, token: 'held', since: '2026-01-01T00:00:00.000Z' }));
	};

	test('an output directory still busy past the wait exits 2 naming it on the last line, and --json still parses', () => {
		const config = configFile('busy', { timeout: 0.05 });
		holdLock(join(TMP, 'out-busy'));
		const r = spawnSync(process.execPath, [CLI, '--config', config], { env: envWith(), encoding: 'utf8' });
		assert.equal(r.status, 2);
		assert.doesNotMatch(r.stderr, /\n\s+at /);
		assert.match(r.stdout.trim().split('\n').at(-1) ?? '', /^design gate error: .*out-busy is in use by another tsumikit-check or tsumikit-render \(pid \d+, since 2026-01-01T00:00:00.000Z\); waited 0s in /);
		const json = cli(config, {});
		assert.equal(json.status, 2);
		const report = JSON.parse(json.stdout);
		assert.equal(report.ok, false);
		assert.match(report.reasons[0], /out-busy is in use by another tsumikit-check/);
		assert.match(json.stderr, /^design gate error: /m);
	});

	test('a lock file never written past its creation is taken over once it is old, not waited on for the whole timeout', async () => {
		const dir = join(TMP, 'out-empty-lock');
		mkdirSync(dir, { recursive: true });
		const file = join(dir, LOCK_FILE);
		writeFileSync(file, '');
		await assert.rejects(lockOut(dir, { timeout: 100, poll: 10, unreadableStale: 60_000 }), OutDirBusy);
		const old = new Date(Date.now() - 120_000);
		utimesSync(file, old, old);
		const release = await lockOut(dir, { timeout: 100, poll: 10, unreadableStale: 60_000 });
		release();
		assert.equal(existsSync(file), false);
	});

	test('tsumikit-render on an output directory a check holds waits for it, then renders', { timeout: 60_000 }, async () => {
		const out = join(TMP, 'out-render');
		holdLock(out);
		const child = spawn(process.execPath, [RENDER_CLI, '--manifest', join(FIX, 'manifest-good.mjs'), '--out', out, '--no-cache'], { env: envWith() });
		let stderr = '';
		const waited = new Promise((done) => child.stderr.on('data', (d) => ((stderr += d), /waiting for the run/.test(stderr) && done(undefined))));
		const closed = new Promise((done) => child.on('close', done));
		assert.equal(await Promise.race([waited.then(() => 'waited'), closed.then(() => 'exited')]), 'waited', stderr);
		assert.equal(existsSync(join(out, 'phone')), false);
		rmSync(join(out, LOCK_FILE));
		assert.equal(await closed, 0, stderr);
		assert.ok(existsSync(join(out, 'phone')));
		assert.equal(existsSync(join(out, LOCK_FILE)), false);
	});
});
