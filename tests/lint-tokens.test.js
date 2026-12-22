import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintPaths, lintSource, selectRules } from '../lint/index.mjs';
import { DEPRECATED_TOKENS, kitTokens, nearestToken } from '../lint/tokens.mjs';

const project = fileURLToPath(new URL('./fixtures/lint/tokens-project', import.meta.url));
const NEW_RULES = ['no-unknown-token', 'no-deprecated-token', 'layout-gap'];

/** @param {string} file @param {string[]} [only] */
async function lint(file, only = NEW_RULES) {
	const { findings } = await lintPaths([join(project, file)], { rules: selectRules({ only }), cwd: project });
	return findings;
}
/** @param {import('../lint/context.mjs').Finding[]} findings */
const brief = (findings) => findings.map((f) => `${f.line} ${/var\([^)]*\)[^;]*$|gap="[^"]*"$/.exec(f.message)?.[0]}`);

test('valid tokens, fallbacks, project-defined names, runtime names, prose and comments pass', async () => {
	assert.deepEqual(await lint('src'), await lint('src/Bad.svelte'));
	assert.deepEqual(await lint('src/Good.svelte'), []);
});

test('no-unknown-token reports each undefined name with the nearest token', async () => {
	assert.deepEqual(brief(await lint('src/Bad.svelte', ['no-unknown-token'])), [
		'5 var(--danger)',
		'14 var(--text-muted)',
		'14 var(--sp-6)',
		'19 var(--r-md)',
		`21 var(${nearestToken('--only-read')})`,
		'22 var(--sp-3)'
	]);
});

test('no-deprecated-token names the replacement, in props and with a fallback too', async () => {
	assert.deepEqual(brief(await lint('src/Bad.svelte', ['no-deprecated-token'])), [
		'15 var(--sp-4) or var(--sp-6)',
		'20 var(--fs-base)',
		'22 var(--sp-2) or var(--sp-1)'
	]);
});

test('no-deprecated-token leaves a name the project defines itself', () => {
	const source = '.a { gap: var(--sp-5); }';
	const rules = selectRules({ only: ['no-deprecated-token'] });
	assert.equal(lintSource('a.css', source, rules).findings.length, 1);
	const tokens = { names: new Set(['--sp-5']), prefixes: new Set() };
	assert.equal(lintSource('a.css', source, rules, { tokens }).findings.length, 0);
});

test('layout-gap reports unitless and named gaps, on renamed and namespaced imports too', async () => {
	assert.deepEqual(brief(await lint('src/Bad.svelte', ['layout-gap'])), [
		'8 gap="var(--sp-3)"',
		'9 gap="var(--sp-3)"',
		'10 gap="var(--sp-2) var(--sp-4)"',
		'11 gap="var(--sp-4)"',
		'12 gap="var(--sp-6)"',
		'13 gap="var(--sp-4)"'
	]);
});

test('layout-gap reads a number literal too', () => {
	const source = "<script>import { Stack } from '@dorsk/tsumikit';</script><Stack gap={3} /><Stack gap={0} />";
	const { findings } = lintSource('a.svelte', source, selectRules({ only: ['layout-gap'] }));
	assert.deepEqual(brief(findings), ['1 gap="var(--sp-3)"']);
});

test('nearestToken stays in the family and always returns a valid, current token', () => {
	const cases = {
		'--radius-md': '--r-md', '--radius-2': '--r-xs', '--space-md': '--sp-3', '--sp-7': '--sp-6', '--sp-20': '--sp-12',
		'--text-xs': '--fs-xs', '--fs-4xl': '--fs-2xl', '--fg-muted': '--text-muted', '--shadow-xl': '--shadow-lg',
		'--border-subtle': '--border', '--bg-sunken': '--bg', '--duration-fast': '--dur-fast', '--font-size-md': '--fs-base'
	};
	for (const [name, want] of Object.entries(cases)) assert.equal(nearestToken(name), want, name);
	const { tokens } = kitTokens();
	for (const odd of ['--x', '--zzz-qqq', '--tw-ring', '--r-', '--sp-huge']) assert.ok(tokens.includes(nearestToken(odd)), odd);
	assert.equal(nearestToken('--gh-ink-sof', ['--gh-ink-soft']), '--gh-ink-soft');
});

test('the deprecated list matches the aliases tokens.css calls deprecated, and every replacement exists', () => {
	const css = readFileSync(new URL('../src/lib/styles/tokens.css', import.meta.url), 'utf8');
	const { tokens } = kitTokens();
	for (const [old, next] of DEPRECATED_TOKENS) {
		assert.match(css, new RegExp(`${old}:`));
		for (const t of next) assert.ok(tokens.includes(t), t);
	}
});

test('no-raw-control names the component for the input type', () => {
	const rules = selectRules({ only: ['no-raw-control'] });
	const say = (/** @type {string} */ html) => lintSource('a.svelte', html, rules).findings[0].message;
	assert.match(say('<input type="radio" />'), /RadioGroup component/);
	assert.match(say('<input type="file" />'), /FileButton or Dropzone/);
	assert.match(say('<input type="range" />'), /Slider/);
	assert.match(say('<input type="checkbox" />'), /Checkbox or Switch/);
	assert.match(say('<input />'), /the Input component/);
	assert.match(say('<input type={kind} />'), /RadioGroup/);
	assert.doesNotMatch(say('<input type="radio" />'), /\bRadio\b/);
});
