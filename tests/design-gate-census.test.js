import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runCheck } from '../gate/check.mjs';
import { tokensPlan } from '../gate/cssdiff.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-census-'));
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
const config = (dir, over = {}) => ({ manifest: './manifest-good.mjs', out: join(dir, 'out'), lint: /** @type {false} */ (false), ...over });

/** @param {string} log */
const lines = (log) =>
	readFileSync(log, 'utf8')
		.trim()
		.split('\n')
		.filter(Boolean)
		.map((l) => /** @type {string[]} */ (JSON.parse(l)));

/** @param {Awaited<ReturnType<typeof runCheck>>} r @param {string} name */
const stage = (r, name) => /** @type {import('../gate/check.mjs').StageResult} */ (r.stages.find((s) => s.stage === name));

describe('tokens census plan', () => {
	const out = join(TMP, 'plan');
	/** @param {string} p @param {string} html */
	const page = (p, html) => {
		mkdirSync(dirname(join(out, p)), { recursive: true });
		writeFileSync(join(out, p), html);
	};
	const marked = '<p data-tsu-data="color" style="color: #123457">x</p>';
	page('phone/a.html', '<p>a</p>');
	page('desktop/a.html', '<p>a</p>');
	page('phone/b.html', '<p>b</p>');
	page('phone/m.html', marked);
	page('desktop/m.html', marked);
	page('desktop/c.html', '<p>c</p>');
	const pages = ['phone/a.html', 'phone/b.html', 'phone/m.html', 'desktop/a.html', 'desktop/c.html', 'desktop/m.html'];

	test('one page per content, in directory order; a page takes the census of its desktop copy unless it carries consumer data or has none', () => {
		const plan = tokensPlan(out, pages, ['desktop/a.html', 'desktop/c.html', 'desktop/m.html']);
		assert.deepEqual(plan.distinct, ['desktop/c.html', 'phone/a.html', 'phone/b.html', 'phone/m.html']);
		assert.equal(plan.copies, 2);
		assert.deepEqual([...plan.twins], [
			['phone/a.html', 'desktop/a.html'],
			['desktop/c.html', 'desktop/c.html']
		]);
		assert.deepEqual([...plan.own.keys()], ['phone/b.html', 'phone/m.html']);
		assert.equal(plan.own.get('phone/b.html'), '<p>b</p>');
		assert.equal(plan.own.get('phone/m.html'), '<p data-tsu-data="color" style="color: var(--accent)">x</p>');
	});

	test('without a desktop census every page takes its own', () => {
		const plan = tokensPlan(out, pages, []);
		assert.equal(plan.twins.size, 0);
		assert.deepEqual([...plan.own.keys()].sort(), plan.distinct);
	});
});

describe('tsumikit-check: tokens from the layout census', () => {
	test('the desktop layout takes the census, phone does not; pages without a desktop copy get a census-only run; tokens reads the census', async () => {
		const dir = appCopy('census');
		const log = join(TMP, 'census.log');
		const pagesLog = join(TMP, 'census-pages.log');
		writeFileSync(log, '');
		writeFileSync(pagesLog, '');
		const r = await runCheck(config(dir), { dir, cache: false, env: envWith({ FAKE_CSSDIFF_LOG: log, FAKE_CSSDIFF_PAGES_LOG: pagesLog }) });
		assert.equal(stage(r, 'tokens').status, 'pass', stage(r, 'tokens').summary);
		const calls = lines(log).filter((a) => a[0] !== '--version');
		const layouts = calls.filter((a) => a[0] === 'layout');
		const own = layouts.filter((a) => a.includes('zoom-blocked'));
		assert.ok(layouts.filter((a) => a.includes('--device')).every((a) => !a.includes('--tokens-out')), 'phone runs take no census');
		assert.ok(layouts.filter((a) => !a.includes('--device')).every((a) => a.includes('--tokens-out')), 'desktop runs take the census');
		assert.equal(own.length, 1);
		assert.deepEqual(own[0].slice(0, 3), ['layout', '--json', '--tokens-out']);
		assert.deepEqual(own[0].slice(4, -1), ['--rule', 'zoom-blocked', '--state', 'none']);
		const tokens = calls.filter((a) => a[0] === 'tokens');
		assert.equal(tokens.length, 1);
		assert.equal(tokens[0].at(-2), '--census');
		assert.deepEqual(lines(pagesLog), [['phone/album.dark.html', 'phone/album.light.html', 'phone/single.dark.html', 'phone/single.light.html']]);
		assert.match(stage(r, 'tokens').summary, /^6 pages, 0 near-duplicates; 2 pages identical to another checked once$/);
	});

	test('each page\'s census is cached with its layout result, so a warm run calls no cssdiff', async () => {
		const dir = appCopy('census-cache');
		const log = join(TMP, 'census-cache.log');
		const env = envWith({ FAKE_CSSDIFF_LOG: log, FAKE_CSSDIFF_FINDINGS: '1' });
		const first = await runCheck(config(dir), { dir, env });
		const [tool] = readdirSync(join(dir, 'out/.cssdiff-cache'));
		const cache = JSON.parse(readFileSync(join(dir, 'out/.cssdiff-cache', tool, 'layout-desktop.json'), 'utf8'));
		assert.deepEqual(
			Object.entries(cache.pages)
				.map(([p, e]) => [p, /** @type {any} */ (e).census.page])
				.sort(),
			[
				['desktop/album.dark.html', 'album.dark.html'],
				['desktop/album.light.html', 'album.light.html']
			]
		);
		writeFileSync(log, '');
		const second = await runCheck(config(dir), { dir, env });
		assert.deepEqual(lines(log).filter((a) => a[0] !== '--version'), []);
		assert.deepEqual(stage(second, 'tokens').findings, stage(first, 'tokens').findings);
		assert.equal(stage(second, 'tokens').status, 'fail');
	});

	test('every shard writes its own census, and the merged census gives the findings of one shard', async () => {
		const dir = appCopy('census-shards');
		const log = join(TMP, 'census-shards.log');
		const env = envWith({ FAKE_CSSDIFF_LOG: log, FAKE_CSSDIFF_FINDINGS: '1' });
		const one = await runCheck(config(dir, { cssdiff: { jobs: 1, shards: 1 } }), { dir, cache: false, env });
		writeFileSync(log, '');
		const many = await runCheck(config(dir, { cssdiff: { jobs: 1, shards: 3 } }), { dir, cache: false, env });
		const outs = lines(log)
			.filter((a) => a[0] === 'layout' && !a.includes('--device') && !a.includes('zoom-blocked'))
			.map((a) => a[a.indexOf('--tokens-out') + 1]);
		assert.equal(outs.length, 2);
		assert.equal(new Set(outs).size, 2);
		assert.equal(stage(many, 'tokens').status, 'fail');
		assert.deepEqual(stage(many, 'tokens').findings, stage(one, 'tokens').findings);
	});

	test('a layout run that writes no census fails it; tokens cannot run without the desktop census', async () => {
		const dir = appCopy('census-missing');
		const env = envWith({ FAKE_CSSDIFF_NO_CENSUS: '1' });
		const all = await runCheck(config(dir), { dir, cache: false, env });
		assert.equal(stage(all, 'layout:desktop').status, 'error');
		assert.match(stage(all, 'layout:desktop').summary, /cssdiff wrote no tokens census/);
		assert.equal(stage(all, 'tokens').status, 'error');
		const album = await runCheck(config(dir), { dir, cache: false, env, entries: ['album'] });
		assert.equal(stage(album, 'tokens').status, 'blocked');
		assert.match(stage(album, 'tokens').summary, /layout:desktop did not finish/);
	});
});
