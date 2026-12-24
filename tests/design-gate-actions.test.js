import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { scopeDrops } from '../gate/baseline.mjs';
import { constraintRecords, findCssdiff, mergeConstraints, runCheck, updateBaseline } from '../gate/check.mjs';
import { allowData } from '../gate/data-allowance.mjs';
import { FRESH, renderOnce } from './helpers/design-gate.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
const REAL = process.env.CSSDIFF_BIN;
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-actions-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

/** @param {Record<string, string>} extra */
const envWith = (extra = {}) => {
	const env = { ...process.env };
	for (const k of Object.keys(env)) if (k === 'CSSDIFF_BIN' || k.startsWith('FAKE_CSSDIFF')) delete env[k];
	return { ...env, CSSDIFF_BIN: FAKE, ...extra };
};

/** @param {Partial<import('../gate/check.mjs').CheckConfig>} over */
const config = (over = {}) => ({ manifest: './manifest-actions.mjs', out: join(TMP, 'out'), lint: /** @type {false} */ (false), ...over });

/** @param {Awaited<ReturnType<typeof runCheck>>} r @param {string} rule */
const pagesWith = (r, rule) =>
	[...new Set(r.stages.flatMap((s) => s.findings).filter((f) => f.rule === rule).map((f) => `${f.page} ${f.message}`))].sort();

describe('kit default action-rows: rows of button-likes, not links or navigation', () => {
	test('a rail of 12 card links and a nav list pass; 3 stacked button rows fail', async () => {
		const r = await runCheck(config(), { dir: FIX, cache: FRESH, env: envWith() });
		assert.deepEqual(pagesWith(r, 'action-rows'), [
			'desktop/button-rows.dark.html 3 rows of actions, max 2',
			'desktop/button-rows.light.html 3 rows of actions, max 2',
			'phone/button-rows.dark.html 3 rows of actions, max 2',
			'phone/button-rows.light.html 3 rows of actions, max 2'
		]);
		const merged = JSON.parse(readFileSync(join(TMP, 'out/constraints.json'), 'utf8')).constraints['action-rows'][0];
		assert.equal(merged.controls, 'button, [role=button], a.btn, [data-tsu=Button], [data-tsu=IconButton], input[type=button], input[type=submit], input[type=reset]');
		assert.equal(merged.ignore, 'nav, [role=navigation], [role=menu], [role=tablist], [role=radiogroup], [role=listbox], [aria-expanded][aria-controls]:not([aria-haspopup]), [data-tsu=InputGroup] > .ig-adorn, li, tr, [role=row], [role=listitem], [role=option], [role=menuitem]');
	});

	test('without the controls and ignore selectors the same rail and nav list fail', async () => {
		const file = join(TMP, 'unscoped.json');
		writeFileSync(file, JSON.stringify({ constraints: { 'action-rows': [{ name: 'page actions', scope: 'main, [data-tsu=PageShell], dialog', max: 2 }] } }));
		const r = await runCheck(config({ cssdiff: { config: file } }), { dir: FIX, cache: FRESH, env: envWith() });
		assert.ok(pagesWith(r, 'action-rows').some((p) => p.startsWith('phone/rail-and-nav.dark.html')));
	});

	test('with cssdiff 0.17 or newer: the rail and nav list pass, the button rows fail', async (t) => {
		const found = REAL ? await findCssdiff({ ...process.env, CSSDIFF_BIN: REAL }) : null;
		if (!found?.ok) {
			t.skip('set CSSDIFF_BIN to a cssdiff 0.17 or newer');
			return;
		}
		const r = await runCheck(config(), { dir: FIX, cache: FRESH, env: { ...process.env, CSSDIFF_BIN: REAL } });
		const rows = pagesWith(r, 'action-rows');
		assert.ok(!rows.some((p) => p.includes('rail-and-nav')), rows.join('\n'));
		assert.ok(rows.some((p) => p.startsWith('phone/button-rows.dark.html')), rows.join('\n'));
		assert.ok(rows.some((p) => p.startsWith('desktop/button-rows.dark.html')), rows.join('\n'));
	});

	test('a kit default replaced by a newer kit default is not checking less; a consumer replacing it is', () => {
		const kit = constraintRecords(mergeConstraints(undefined, true));
		const former = { kind: 'action-rows', id: '{"name":"page actions","scope":"main, [data-tsu=PageShell], dialog"}', max: 2 };
		/** @param {import('../gate/baseline.mjs').ConstraintRecord[]} old @param {import('../gate/baseline.mjs').ConstraintRecord[]} cur */
		const drops = (old, cur) =>
			scopeDrops(
				{ lintRules: null, lintPaths: [], pages: [], widths: '320', stress: [], failOn: [], constraints: old, contrastExceptions: [], requireContrastCoverage: null, tokens: false },
				{ lintRules: null, lintPaths: [], pages: [], widths: '320', stress: [], failOn: [], constraints: cur, contrastExceptions: [], requireContrastCoverage: null, tokens: false }
			);
		assert.deepEqual(drops([former, ...kit.filter((c) => c.kind !== 'action-rows')], kit), []);
		assert.ok(kit.find((c) => c.kind === 'action-rows')?.kit);
		const mine = { kind: 'action-rows', id: '{"controls":"button","name":"page actions","scope":"main"}', max: 2 };
		assert.match(drops(kit, [mine, ...kit.filter((c) => c.kind !== 'action-rows')]).join('\n'), /constraint action-rows .*page actions.* removed or changed/);
	});
});

describe('per-entry widths', () => {
	const widthsManifest = (/** @type {string} */ name, /** @type {unknown} */ desktop, /** @type {unknown} */ phone) => {
		const file = join(TMP, `${name}.mjs`);
		writeFileSync(
			file,
			`export default ${JSON.stringify({
				vite: join(FIX, 'vite.config.mjs'),
				baseTheme: 'light',
				css: [join(FIX, 'app.css')],
				themes: ['light'],
				entries: [
					{ id: 'album', view: join(FIX, 'views/Album.svelte'), fixture: join(FIX, 'fixtures-album.js') },
					{ id: 'wide', view: join(FIX, 'views/Album.svelte'), fixture: join(FIX, 'fixtures-album.js'), viewports: ['desktop'], ...(desktop ? { widths: desktop } : {}) },
					{ id: 'pocket', view: join(FIX, 'views/Album.svelte'), fixture: join(FIX, 'fixtures-single.js'), viewports: ['phone'], ...(phone ? { widths: phone } : {}) }
				]
			})};\n`
		);
		return file;
	};

	test('an entry checks its own widths; the others keep the device defaults', async () => {
		const log = join(TMP, 'widths.log');
		writeFileSync(log, '');
		const r = await runCheck(
			{ manifest: widthsManifest('widths', { desktop: '1024..1440:32' }, '360,412'), out: join(TMP, 'out-widths'), lint: false, widths: '320,1440' },
			{ dir: TMP, cache: FRESH, env: envWith({ FAKE_CSSDIFF_LOG: log }) }
		);
		assert.equal(r.ok, true, JSON.stringify(r.stages.filter((s) => s.status !== 'pass'), null, 1));
		const calls = readFileSync(log, 'utf8')
			.trim()
			.split('\n')
			.map((l) => /** @type {string[]} */ (JSON.parse(l)))
			.filter((a) => a[0] === 'layout' && !a.includes('zoom-blocked'))
			.map((a) => a.filter((x, i) => x !== '--tokens-out' && a[i - 1] !== '--tokens-out'));
		const viewportArgs = calls.map((a) => a.slice(2, a.indexOf('--config')).join(' ')).sort();
		assert.deepEqual(viewportArgs, [
			'--device mobile',
			'--device mobile --viewport 360x844,412x844',
			'--viewport 320x900,1440x900',
			'--widths 1024..1440:32'
		]);
		assert.deepEqual(r.baseline.scope.entryWidths, { 'desktop/wide': '1024..1440:32', 'phone/pocket': '360,412' });
		assert.equal(r.stages.find((s) => s.stage === 'layout:desktop')?.summary, '2 pages, 0 warnings');
		assert.equal(r.stages.find((s) => s.stage === 'layout:phone')?.summary, '2 pages, 0 warnings');
	});

	test('the baseline records them: narrowing an entry, or giving one fewer widths than it inherited, is checking less', async () => {
		const out = join(TMP, 'out-narrow');
		const baseline = join(TMP, 'narrow-baseline.json');
		const run = (/** @type {unknown} */ desktop, /** @type {unknown} */ phone) =>
			runCheck(
				{ manifest: widthsManifest('narrow', desktop, phone), out, lint: false, widths: '320,1440', baseline },
				{ dir: TMP, cache: FRESH, env: envWith() }
			);
		const first = await run('320,768,1440', undefined);
		assert.equal(updateBaseline(first).ok, true);
		assert.deepEqual(JSON.parse(readFileSync(baseline, 'utf8')).scope.entryWidths, { 'desktop/wide': '320,768,1440' });
		const same = await run('320,768,1440', undefined);
		assert.equal(same.ok, true, JSON.stringify(same.stages.filter((s) => s.status !== 'pass'), null, 1));
		const narrower = await run('320,1440', undefined);
		assert.equal(narrower.ok, false);
		const why = (/** @type {Awaited<ReturnType<typeof runCheck>>} */ r) => r.stages.find((s) => s.stage === 'baseline')?.findings.map((f) => f.message).join('\n') ?? '';
		assert.match(why(narrower), /desktop\/wide widths 320,768,1440 narrowed to 320,1440/);
		assert.equal(updateBaseline(narrower).ok, false);
		const phone = await run('320,768,1440', '390');
		assert.match(why(phone), /phone\/pocket widths device narrowed to 390/);
		assert.equal((await run('320,768,1440', '320,390,844')).ok, true, 'more phone widths than the device default checks more');
	});

	test('widths the manifest cannot use fail the render', async () => {
		const r = await runCheck(
			{ manifest: widthsManifest('bad-widths', { tablet: '768' }, 'wide'), out: join(TMP, 'out-bad-widths'), lint: false },
			{ dir: TMP, cache: FRESH, env: envWith() }
		);
		const messages = r.stages.find((s) => s.stage === 'render')?.findings.map((f) => `${f.entry}: ${f.message}`) ?? [];
		assert.deepEqual(messages.sort(), ['pocket: "widths" "wide" is not a list (360,390) or a range (320..1440:8)', 'wide: "widths" has an unknown viewport "tablet" (phone or desktop)']);
	});
});

describe('data colour and size allowance for tokens', () => {
	test('the colour of a marked element is the accent token in the tokens copy; its other declarations stay', () => {
		const html = '<main><span class="dot svelte-x1" data-tsu-data="color" style="display: inline-block; background-color: #123457; --badge-ink: rgb(1 2 3)"></span></main>';
		const r = allowData(html);
		assert.deepEqual(r.misuse, []);
		assert.equal(r.html, '<main><span class="dot svelte-x1" data-tsu-data="color" style="display: inline-block; background-color: var(--accent); --badge-ink: var(--accent)"></span></main>');
		const size = allowData('<div data-tsu-data="size" style="--avatar-size: 37px; width: 37px; color: #123457"></div>');
		assert.equal(size.html, '<div data-tsu-data="size" style="color: #123457"></div>');
		assert.equal(allowData('<p style="color: #123457">x</p>').html, '<p style="color: #123457">x</p>');
	});

	test('a mark with no consumer value of its kind, or an unknown kind, is a misuse', () => {
		assert.deepEqual(
			allowData('<p class="chrome" data-tsu-data="color">x</p><i data-tsu-data="size" style="color: red"></i><b data-tsu-data="tone" style="color: red"></b>').misuse.map((m) => `${m.element}: ${m.message.split(':')[0]}`),
			['p.chrome: data-tsu-data="color" on an element whose inline style carries no color value', 'i: data-tsu-data="size" on an element whose inline style carries no size value', 'b: data-tsu-data="tone" names an unknown kind tone (color, size)']
		);
	});

	const out = join(TMP, 'out-data');
	before(() => renderOnce(join(FIX, 'manifest-data.mjs'), out, ['light']));

	/** @param {string} entry @param {Record<string, string>} [env] */
	const tokensOf = async (entry, env = { FAKE_CSSDIFF_INLINE_TOKENS: '1' }) => {
		const r = await runCheck(
			{ manifest: './manifest-data.mjs', out, lint: false, themes: ['light'] },
			{ dir: FIX, cache: FRESH, entries: [entry], env: envWith(env) }
		);
		return /** @type {import('../gate/check.mjs').StageResult} */ (r.stages.find((s) => s.stage === 'tokens'));
	};

	test('tokens passes a consumer colour on a marked element and fails the same colour unmarked', async () => {
		const marked = await tokensOf('data-marked');
		assert.equal(marked.status, 'pass', JSON.stringify(marked.findings));
		const unmarked = await tokensOf('data-unmarked');
		assert.equal(unmarked.status, 'fail');
		assert.ok(unmarked.findings.some((f) => f.value === '#123457' && f.rule === 'background:off-scale'));
	});

	test('the mark on an element without consumer data is reported, and fails tokens', async () => {
		const chrome = await tokensOf('data-chrome');
		assert.equal(chrome.status, 'fail');
		assert.deepEqual(
			chrome.findings.map((f) => [f.rule, f.page, f.element]),
			[
				['data-allowance', 'phone/data-chrome.light.html', 'p.chrome'],
				['data-allowance', 'desktop/data-chrome.light.html', 'p.chrome']
			]
		);
		assert.match(chrome.summary, /2 data-tsu-data marks on an element without consumer data/);
	});
});
