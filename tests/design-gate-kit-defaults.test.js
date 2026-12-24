import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { acrossModal, constraintRecords, findCssdiff, labelPath, mergeConstraints, modalPaths, readLayout, runCheck } from '../gate/check.mjs';
import { allowData } from '../gate/data-allowance.mjs';
import { FRESH, renderOnce } from './helpers/design-gate.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(REPO, 'tests/fixtures/design-gate');
const FAKE = join(FIX, 'fake-cssdiff.mjs');
const REAL = process.env.CSSDIFF_BIN;
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-kit-defaults-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
const OUT = await renderOnce(join(FIX, 'manifest-defaults.mjs'), join(TMP, 'out'), ['light']);

/** @param {Record<string, string>} extra */
const envWith = (extra = {}) => {
	const env = { ...process.env };
	for (const k of Object.keys(env)) if (k === 'CSSDIFF_BIN' || k.startsWith('FAKE_CSSDIFF')) delete env[k];
	return { ...env, CSSDIFF_BIN: FAKE, ...extra };
};

/** @param {Record<string, unknown>} [cssdiff] @param {string[]} [entries] @param {NodeJS.ProcessEnv} [env] */
const check = (cssdiff = {}, entries = undefined, env = envWith()) =>
	runCheck(
		{ manifest: './manifest-defaults.mjs', out: OUT, lint: false, themes: ['light'], cssdiff: { tokens: false, ...cssdiff } },
		{ dir: FIX, cache: FRESH, entries, env }
	);

/** @param {Awaited<ReturnType<typeof runCheck>>} r @param {(f: import('../gate/check.mjs').Finding) => boolean} keep */
const found = (r, keep) =>
	[...new Set(r.stages.flatMap((s) => s.findings).filter(keep).map((f) => `${f.rule} ${f.page} ${(f.element ?? '').replace(/\.svelte-[a-z0-9]+/g, '')} ${f.message}`))].sort();

describe('kit default action-rows: composite widgets and declared showcases', () => {
	test('a radiogroup, a listbox, stacked disclosure toggles, a button inside a field and per-item rows are not action rows; a showcase counts unless allowShowcase', async () => {
		const r = await check({}, ['composite']);
		assert.deepEqual(found(r, (f) => f.rule === 'action-rows'), [
			'action-rows desktop/composite.light.html html > body > main 4 rows of actions, max 2',
			'action-rows phone/composite.light.html html > body > main 4 rows of actions, max 2'
		]);
		const shown = await check({ allowShowcase: true }, ['composite']);
		assert.deepEqual(found(shown, (f) => f.rule === 'action-rows'), []);
	});

	test('allowShowcase widens every action-rows ignore, and the baseline sees it as the app’s own constraint', () => {
		const plain = mergeConstraints(undefined, true)['action-rows'][0];
		assert.equal(plain.ignore, 'nav, [role=navigation], [role=menu], [role=tablist], [role=radiogroup], [role=listbox], [aria-expanded][aria-controls]:not([aria-haspopup]), [data-tsu=InputGroup] > .ig-adorn, li, tr, [role=row], [role=listitem], [role=option], [role=menuitem]');
		const shown = mergeConstraints(undefined, true, true);
		assert.equal(shown['action-rows'][0].ignore, `${plain.ignore}, [data-floor-showcase]`);
		assert.equal(constraintRecords(mergeConstraints(undefined, true), true)[0].kit, true);
		assert.equal(constraintRecords(shown, true)[0].kit, undefined);
	});
});

describe('kit default single-line: multi-row composite buttons and two-line nav labels', () => {
	test('Metric, Dropzone and the RichSelect trigger are not labels; a stacked labels="fit" NavBar is exempt; plain buttons and navs are not', async () => {
		const r = await check({}, ['labels']);
		const wrapped = r.stages.flatMap((s) => s.findings).filter((f) => f.rule === 'single-line' && f.page === 'phone/labels.light.html');
		assert.deepEqual(wrapped.map((f) => `${f.path} ${f.role}`).sort(), ['/html[1]/body[1]/main[1]/button[3] button label', '/html[1]/body[1]/main[1]/nav[2]/a[1] nav label']);
	});
});

describe('kit default page-content inset and modal dialogs, with cssdiff 0.17 or newer', () => {
	test('a dialog in the PageShell column is not content; an opened modal leaves the page behind it out of pair findings', async (t) => {
		const real = REAL ? await findCssdiff({ ...process.env, CSSDIFF_BIN: REAL }) : null;
		if (!real?.ok) {
			t.skip('set CSSDIFF_BIN to a cssdiff 0.17 or newer');
			return;
		}
		const env = { ...process.env, CSSDIFF_BIN: REAL };
		const r = await check({}, ['labels', 'modal-sheet', 'own-open-dialog', 'shell-dialog'], env);
		assert.deepEqual(found(r, (f) => f.rule === 'inset'), []);
		assert.deepEqual(found(r, (f) => f.rule === 'single-line' && f.page === 'phone/labels.light.html'), [
			'single-line phone/labels.light.html html > body > main > nav.navbar.stacked[2] > a.navbar-link wraps onto 3 lines'
		]);
		const pairs = found(r, (f) => f.rule === 'tap-target' && f.message.startsWith('hit area overlaps'));
		assert.equal(pairs.filter((p) => p.includes('modal-sheet')).length, 0, pairs.join('\n'));
		assert.equal(pairs.filter((p) => p.includes('phone/own-open-dialog')).length, 2, 'a dialog open in the markup is not modal');
		for (const vp of ['phone', 'desktop']) {
			assert.match(r.stages.find((s) => s.stage === `layout:${vp}`)?.summary ?? '', /2 findings pairing an open modal dialog with the inert page behind it left out/);
		}
		const html = readFileSync(join(OUT, 'phone/modal-sheet.light.html'), 'utf8');
		assert.deepEqual(modalPaths(html), ['/html[1]/body[1]/main[1]/dialog[1]']);
		assert.deepEqual(modalPaths(readFileSync(join(OUT, 'phone/own-open-dialog.light.html'), 'utf8')), []);
	});
});

describe('pair findings across an open modal dialog', () => {
	const modals = ['/html[1]/body[1]/main[1]/dialog[1]'];
	const inDialog = { path: '/html[1]/body[1]/main[1]/dialog[1]/div[1]/button[1]', element: 'html > body > main > dialog.sheet > div.panel > button.btn-icon' };

	test('a cssdiff label reads as its XPath', () => {
		assert.equal(labelPath('html > body > main.svelte-x > div.chip-row > a.chip.svelte-x[2]'), '/html[1]/body[1]/main[1]/div[1]/a[2]');
		assert.equal(labelPath('html > body > div#app.shell[3] > dialog'), '/html[1]/body[1]/div[3]/dialog[1]');
	});

	test('only a tap-target or overlap pairing an element inside the modal with one outside is across it', () => {
		const outside = 'html > body > main > div.chip-row > a.chip[2]';
		const inside = 'html > body > main > dialog.sheet > div.panel > button.btn-icon[2]';
		assert.equal(acrossModal({ rule: 'tap-target', subject: `hit area overlaps ${outside}`, ...inDialog }, modals), true);
		assert.equal(acrossModal({ rule: 'overlap', subject: `overlaps ${outside}`, ...inDialog }, modals), true);
		assert.equal(acrossModal({ rule: 'tap-target', subject: `hit area overlaps ${inside}`, ...inDialog }, modals), false);
		assert.equal(acrossModal({ rule: 'tap-target', subject: `hit area overlaps ${outside}`, path: '/html[1]/body[1]/main[1]/div[2]/a[1]' }, modals), false);
		assert.equal(acrossModal({ rule: 'tap-target', subject: 'smaller than 44px', ...inDialog }, modals), false);
		assert.equal(acrossModal({ rule: 'contrast', subject: `overlaps ${outside}`, ...inDialog }, modals), false);
		assert.equal(acrossModal({ rule: 'tap-target', subject: `hit area overlaps ${outside}`, ...inDialog }, []), false);
	});

	test('a layout run whose only error is across the modal passes and says what it left out', () => {
		const finding = { rule: 'tap-target', severity: 'error', subject: 'hit area overlaps html > body > main > div.chip-row > a.chip[2]', ...inDialog };
		const r = { code: 1, stdout: JSON.stringify({ pages: [{ page: 'sheet.dark.html', findings: [finding] }] }), stderr: '', timedOut: false };
		const guard = { maxShare: 5, blocks: () => 10, modals: () => modals };
		const read = readLayout('layout:phone', 'phone', r, 1, 1000, undefined, guard);
		assert.equal(read.status, 'pass', read.summary);
		assert.deepEqual(read.findings, []);
		assert.match(read.summary, /1 finding pairing an open modal dialog with the inert page behind it left out/);
		const plain = readLayout('layout:phone', 'phone', r, 1, 1000, undefined, { ...guard, modals: () => [] });
		assert.equal(plain.status, 'fail');
	});
});

describe('data colour allowance keeps derived tints on the scale', () => {
	test('a marked colour becomes the accent token in the tokens copy, a marked size is removed', () => {
		const r = allowData('<span class="badge" data-tsu-data="color size" style="color: #123457; --hue: oklch(0.6 0.1 30); width: 37px; display: inline-flex"></span>');
		assert.deepEqual(r.misuse, []);
		assert.equal(r.html, '<span class="badge" data-tsu-data="color size" style="color: var(--accent); --hue: var(--accent); display: inline-flex"></span>');
	});
});

describe('data colour allowance with the real cssdiff', () => {
	test('a data-coloured Dot glows in its own colour on the scale; a literal off-scale shadow on it is still reported', async (t) => {
		const real = REAL ? await findCssdiff({ ...process.env, CSSDIFF_BIN: REAL }) : null;
		if (!real?.ok) {
			t.skip('set CSSDIFF_BIN to a cssdiff 0.24.0 or newer');
			return;
		}
		const out = await renderOnce(join(FIX, 'manifest-dot.mjs'), join(TMP, 'out-dot'), ['dark']);
		/** @param {string} entry */
		const tokens = async (entry) => {
			const r = await runCheck(
				{ manifest: './manifest-dot.mjs', out, lint: false, themes: ['dark'], cssdiff: { scale: 'site' } },
				{ dir: FIX, cache: FRESH, entries: [entry], env: { ...process.env, CSSDIFF_BIN: REAL } }
			);
			return /** @type {import('../gate/check.mjs').StageResult} */ (r.stages.find((s) => s.stage === 'tokens'));
		};
		const glow = await tokens('dot-glow');
		assert.equal(glow.status, 'pass', glow.summary);
		const literal = await tokens('dot-literal-shadow');
		assert.equal(literal.status, 'fail', literal.summary);
		const shadows = literal.findings.filter((f) => /shadow/.test(f.rule));
		assert.ok(shadows.length, JSON.stringify(literal.findings));
		assert.ok(shadows.every((f) => /span\.dot\.dot-colored/.test(f.element ?? '') && /#123457|18, 52, 87|7px/i.test(`${f.value} ${f.message}`)), JSON.stringify(shadows));
	});
});
