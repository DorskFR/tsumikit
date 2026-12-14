import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { disabledFor, lintPaths, lintSource, resolveOverrides, selectRules } from '../lint/index.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'lint-profile-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

const RAW = '<button type="button">Go</button>\n<div style="font-family: Georgia">x</div>\n';

describe('lint overrides', () => {
	test('an override names files, the rules they skip and a reason; composition rules are never skipped per file', () => {
		const ok = resolveOverrides([{ files: ['src/ui/*.svelte'], disable: ['no-raw-control'], reason: 'the control' }]);
		assert.deepEqual(ok, [{ files: ['src/ui/*.svelte'], disable: ['no-raw-control'], reason: 'the control' }]);
		assert.throws(() => resolveOverrides([{ files: ['a'], disable: ['page-inset'], reason: 'x' }]), /composition rules cannot be disabled per file \(page-inset\)/);
		assert.throws(() => resolveOverrides([{ files: ['a'], disable: ['no-raw-control'] }]), /"reason" is required/);
		assert.throws(() => resolveOverrides([{ files: ['a'], disable: ['nope'], reason: 'x' }]), /unknown rule nope/);
		assert.throws(() => resolveOverrides([{ files: [], disable: ['motion'], reason: 'x' }]), /"files" must list paths or globs/);
		assert.throws(() => resolveOverrides([{ files: ['a'], disable: ['motion'], reason: 'x', why: 1 }]), /unknown key why/);
		assert.throws(() => resolveOverrides({}), /"overrides" must be a list/);
	});

	test('paths and globs match from the config directory: * stays in one directory, ** crosses them', () => {
		const o = resolveOverrides([{ files: ['src/ui/Button.svelte', 'src/kit/*.svelte', 'src/deep/**/*.css'], disable: ['no-raw-control'], reason: 'r' }]);
		const hit = (/** @type {string} */ f) => disabledFor(o, f).has('no-raw-control');
		assert.deepEqual(
			['src/ui/Button.svelte', 'src/ui/Buttons.svelte', 'src/kit/A.svelte', 'src/kit/x/A.svelte', 'src/deep/a.css', 'src/deep/x/y/a.css'].map(hit),
			[true, false, true, false, true, true]
		);
	});

	test('an exempt file skips only the listed rules, and the run reports what it skipped', async () => {
		const dir = join(TMP, 'paths');
		mkdirSync(join(dir, 'ui'), { recursive: true });
		writeFileSync(join(dir, 'ui/Control.svelte'), RAW);
		writeFileSync(join(dir, 'ui/Other.svelte'), RAW);
		const overrides = resolveOverrides([{ files: ['ui/Control.svelte'], disable: ['no-raw-control'], reason: 'the control' }]);
		const r = await lintPaths([join(dir, 'ui')], { cwd: dir, base: dir, overrides });
		const by = (/** @type {string} */ file) => r.findings.filter((f) => f.file === file).map((f) => f.rule).sort();
		assert.deepEqual(by('ui/Control.svelte'), ['no-raw-font']);
		assert.deepEqual(by('ui/Other.svelte'), ['no-raw-control', 'no-raw-font']);
		assert.deepEqual(r.exempt, [{ file: 'ui/Control.svelte', rules: ['no-raw-control'] }]);
	});

	test('the CLI reads overrides from --config, relative to that file, and lists them under "exempt"', () => {
		const dir = join(TMP, 'cli');
		mkdirSync(join(dir, 'app/ui'), { recursive: true });
		writeFileSync(join(dir, 'app/ui/Control.svelte'), RAW);
		writeFileSync(join(dir, 'app/lint.json'), JSON.stringify({ overrides: [{ files: ['ui/Control.svelte'], disable: ['no-raw-control'], reason: 'the control' }] }));
		const r = spawnSync(process.execPath, [join(REPO, 'lint/cli.mjs'), '--json', '--config', 'app/lint.json', 'app/ui'], { cwd: dir, encoding: 'utf8' });
		const json = JSON.parse(r.stdout);
		assert.deepEqual(json.exempt, [{ file: 'app/ui/Control.svelte', rules: ['no-raw-control'] }]);
		assert.deepEqual(json.findings.map((/** @type {{ rule: string }} */ f) => f.rule), ['no-raw-font']);
		writeFileSync(join(dir, 'app/lint.json'), JSON.stringify({ overrides: [{ files: ['ui/Control.svelte'], disable: ['raw-action-row'], reason: 'x' }] }));
		const refused = spawnSync(process.execPath, [join(REPO, 'lint/cli.mjs'), '--config', 'app/lint.json', 'app/ui'], { cwd: dir, encoding: 'utf8' });
		assert.equal(refused.status, 2);
		assert.match(refused.stderr, /composition rules cannot be disabled per file/);
	});
});

describe('the kit-internal profile', () => {
	test('only the atoms that are the raw controls skip no-raw-control, and every listed file exists', () => {
		const config = JSON.parse(readFileSync(join(REPO, 'tsumikit-lint.config.json'), 'utf8'));
		const overrides = resolveOverrides(config.overrides);
		assert.deepEqual(
			overrides.map((o) => o.disable),
			[['no-raw-control']]
		);
		const atoms = ['Button', 'Checkbox', 'Input', 'Select', 'Slider', 'Switch', 'Textarea'].map((n) => `src/lib/components/atoms/${n}.svelte`);
		assert.deepEqual(overrides[0].files, atoms);
		for (const f of atoms) assert.ok(existsSync(join(REPO, f)), f);
		assert.equal(disabledFor(overrides, 'src/lib/components/atoms/Badge.svelte').size, 0);
		assert.equal(disabledFor(overrides, 'src/demo/atoms/Button/01-Overview.svelte').size, 0);
	});
});

describe('rule fixes', () => {
	test('motion allows paint-only properties and still flags layout ones', () => {
		const css = [
			'.a { transition: background-position 1s, background-size 1s, clip-path 1s, border-radius 1s; }',
			'.b { transition: stroke-dashoffset 1s, stroke-dasharray 1s; }',
			'@keyframes shimmer { to { background-position: 100% 0; clip-path: inset(0); } }',
			'.c { transition: height 1s; }'
		].join('\n');
		const { findings } = lintSource('x.css', css, selectRules({ only: ['motion'] }));
		assert.deepEqual(
			findings.map((f) => f.line),
			[4]
		);
	});

	test('no-raw-font skips the font-family that @font-face defines, not one a rule uses', () => {
		const css = '@font-face {\n\tfont-family: "Inter";\n\tsrc: url("./inter.woff2");\n}\n.x {\n\tfont-family: "Inter";\n}\n';
		const { findings } = lintSource('x.css', css, selectRules({ only: ['no-raw-font'] }));
		assert.deepEqual(
			findings.map((f) => f.line),
			[6]
		);
	});
});
