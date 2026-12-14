import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { COMPOSITION_RULES, DEFAULT_COMPOSITION, lintSource, resolveComposition, selectRules } from '../lint/index.mjs';

const DIR = 'tests/fixtures/lint/composition';
const root = fileURLToPath(new URL('..', import.meta.url));
const cli = fileURLToPath(new URL('../lint/cli.mjs', import.meta.url));
const run = promisify(execFile);
const composition = () => selectRules().filter((r) => COMPOSITION_RULES.has(r.id));

/** @param {string} name */
const read = (name) => readFile(new URL(`../${DIR}/${name}`, import.meta.url), 'utf8');

/**
 * @param {string} name
 * @param {string} [source]
 * @param {import('../lint/context.mjs').LintOptions} [options]
 */
async function lint(name, source, options) {
	return lintSource(`${DIR}/${name}`, source ?? (await read(name)), composition(), options).findings;
}

/** @param {string} a @param {string} b */
function hunk(a, b) {
	const x = a.split('\n');
	const y = b.split('\n');
	let i = 0;
	while (i < x.length && i < y.length && x[i] === y[i]) i++;
	let j = 0;
	while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
	return { removed: x.length - i - j, added: y.length - i - j };
}

/** @type {Array<[fixture: string, rule: string, where: string, message: RegExp]>} */
const CASES = [
	['row-branches', 'raw-action-row', '10:2', /row of 2 actions beside <Header> \(DetailHeader\) \(line 7\).*`secondary` actions/],
	['row-snippet', 'raw-action-row', '7:2', /row of 2 actions beside <K\.DetailHeader> \(line 11\)/],
	['row-inside', 'raw-action-row', '8:3', /button written inside <DetailHeader>.*onselect \| href.*More menu/],
	['row-alias', 'raw-action-row', '8:1', /button beside <Hdr> \(DetailHeader\)/],
	['dup-literal', 'duplicate-action-id', '11:3', /"play" for target "track-1" repeats the one at line 9/],
	['dup-spread', 'duplicate-action-id', '4:61', /"share" repeats the one at line 3 in <Bar> \(ActionBar\)/],
	['dup-branches', 'duplicate-action-id', '6:85', /"shuffle" repeats/],
	['dup-snippet', 'duplicate-action-id', '6:18', /"play" repeats the one at line 7/],
	['inset-scoped', 'page-inset', '11:3', /padding-inline: var\(--sp-4\) .*<PageShell> owns the page gutter/],
	['inset-inline', 'page-inset', '8:12', /margin: 0 var\(--sp-6\) .*<Shell> \(PageShell\)/],
	['inset-utility', 'page-inset', '7:12', /class px-4 /],
	['inset-container', 'page-inset', '6:7', /class container on a page section inside <PageShell>/],
	['inset-descendant', 'page-inset', '11:3', /padding: var\(--sp-2\) var\(--sp-4\)/],
	['width-scoped', 'fixed-content-width', '11:3', /width: 20rem .*use max-width \(fluid\)/],
	['width-inline', 'fixed-content-width', '7:6', /min-width: 480px/],
	['width-icon', 'fixed-content-width', '11:3', /width: 1\.25rem .*use var\(--icon-lg\)/]
];

for (const [fixture, rule, where, message] of CASES) {
	test(`${rule}: ${fixture} fails, its one-edit -ok variant passes`, async () => {
		const bad = await read(`${fixture}.svelte`);
		const good = await read(`${fixture}-ok.svelte`);
		const found = await lint(`${fixture}.svelte`, bad);
		assert.deepEqual(
			found.map((f) => `${f.rule} ${f.line}:${f.column}`),
			[`${rule} ${where}`],
			JSON.stringify(found, null, 1)
		);
		assert.match(found[0].message, message);
		assert.equal(found[0].severity, 'error');
		assert.deepEqual(await lint(`${fixture}-ok.svelte`, good), []);
		const { removed, added } = hunk(bad, good);
		assert.ok(removed + added > 0 && removed <= 2 && added <= 1, `${fixture}: one edit (-${removed} +${added})`);
	});
}

test('loops, .map(), unknown spreads and dynamic class/style stay silent (left to the rendered check)', async () => {
	assert.deepEqual(await lint('loops-silent.svelte'), []);
});

test('components that are not imported from the kit are not managed', async () => {
	assert.deepEqual(await lint('not-kit.svelte'), []);
});

test('consumer config extends the managed components with their own wrappers', async () => {
	const options = {
		composition: resolveComposition({
			headers: ['./DetailHeader.svelte#default'],
			shells: ['./PageShell.svelte#default']
		})
	};
	const found = await lint('not-kit.svelte', undefined, options);
	assert.deepEqual(
		found.map((f) => `${f.rule} ${f.line}`),
		['duplicate-action-id 8', 'raw-action-row 9', 'page-inset 10', 'fixed-content-width 10']
	);
});

test('resolveComposition only extends the defaults and rejects bad shapes', () => {
	const merged = resolveComposition({ headers: ['AlbumHeader'] });
	assert.deepEqual(merged.headers, [...DEFAULT_COMPOSITION.headers, 'AlbumHeader']);
	assert.deepEqual(merged.shells, DEFAULT_COMPOSITION.shells);
	assert.throws(() => resolveComposition(/** @type {any} */ ({ heders: [] })), /unknown composition key/);
	assert.throws(() => resolveComposition({ shells: 'DetailShell' }), /array of names/);
});

const INSET = `<script>
	import { PageShell } from '@dorsk/tsumikit';
</script>

<PageShell>
	<!-- IGNORE -->
	<section style="padding-inline: var(--sp-4)"></section>
</PageShell>
`;
/** @param {string} comment */
const withIgnore = (comment) => lint('ignore.svelte', INSET.replace('<!-- IGNORE -->', comment));

test('a per-line ignore naming the rule with a reason suppresses one composition finding', async () => {
	assert.equal((await withIgnore('<!-- IGNORE -->')).length, 1);
	assert.deepEqual(await withIgnore('<!-- tsumikit-lint-ignore page-inset -- hero art bleeds to the edge -->'), []);
	assert.deepEqual(await withIgnore('<!-- tsumikit-lint-ignore spacing-scale, page-inset -- full-bleed art -->'), []);
});

test('an ignore without a reason, a blanket ignore or one for another rule does not suppress it', async () => {
	const [noReason] = await withIgnore('<!-- tsumikit-lint-ignore page-inset -->');
	assert.match(noReason.message, /needs a reason: tsumikit-lint-ignore page-inset -- <why>/);
	const [emptyReason] = await withIgnore('<!-- tsumikit-lint-ignore page-inset -- -->');
	assert.match(emptyReason.message, /needs a reason/);
	const [blanket] = await withIgnore('<!-- tsumikit-lint-ignore -->');
	assert.match(blanket.message, /blanket ignore does not cover page-inset/);
	assert.equal((await withIgnore('<!-- tsumikit-lint-ignore spacing-scale -- tokens -->')).length, 1);
});

test('an ignore only covers the next line, never the file', async () => {
	const source = `<!-- tsumikit-lint-ignore page-inset -- top of file -->\n${INSET}`;
	assert.equal((await lint('ignore.svelte', source)).length, 1);
});

/** @param {string[]} lines @param {number} line */
const offsetOf = (lines, line) => lines.slice(0, line - 1).join('\n').length;

test('blanket ignores on every finding line cannot make the failing fixtures pass', async () => {
	const forms = ['<!-- tsumikit-lint-ignore -->', '/* tsumikit-lint-ignore */', '// tsumikit-lint-ignore'];
	for (const [fixture] of CASES) {
		const source = await read(`${fixture}.svelte`);
		for (const finding of await lint(`${fixture}.svelte`, source)) {
			const lines = source.split('\n');
			const inStyle = source.lastIndexOf('<style', offsetOf(lines, finding.line)) > source.lastIndexOf('</style>', offsetOf(lines, finding.line));
			let checked = false;
			for (const form of inStyle ? [forms[1]] : forms) {
				const patched = [...lines.slice(0, finding.line - 1), form, ...lines.slice(finding.line - 1)].join('\n');
				const after = lintSource(`${DIR}/${fixture}.svelte`, patched, selectRules());
				if (after.error) continue;
				const same = after.findings.filter((f) => f.rule === finding.rule && f.line === finding.line + 1);
				assert.equal(same.length, 1, `${fixture}: ${form}`);
				assert.match(same[0].message, /blanket ignore does not cover/);
				checked = true;
				break;
			}
			assert.ok(checked, `${fixture}: no ignore form parsed at line ${finding.line}`);
		}
	}
});

test('composition rules cannot be disabled through the API', () => {
	assert.throws(() => selectRules({ disable: ['page-inset'] }), /composition rules cannot be disabled \(page-inset\)/);
	assert.ok(selectRules({ disable: ['motion'] }).some((r) => r.id === 'page-inset'));
});

/** @param {string[]} args */
async function cliRun(args) {
	try {
		const { stdout, stderr } = await run(process.execPath, [cli, ...args], { cwd: root });
		return { code: 0, stdout, stderr };
	} catch (err) {
		const e = /** @type {import('node:child_process').ExecFileException & { stdout: string, stderr: string }} */ (err);
		return { code: e.code, stdout: e.stdout, stderr: e.stderr };
	}
}

test('cli: composition findings print path:line:col rule message and exit 1', async () => {
	const { code, stdout } = await cliRun([`${DIR}/width-scoped.svelte`]);
	assert.equal(code, 1);
	assert.match(stdout, /^tests\/fixtures\/lint\/composition\/width-scoped\.svelte:11:3\s+fixed-content-width\s+width: 20rem/m);
});

test('cli --json lists the composition rules and every finding with severity', async () => {
	const { code, stdout } = await cliRun(['--json', DIR]);
	assert.equal(code, 1);
	/** @type {{ rules: string[], errorCount: number, findings: import('../lint/context.mjs').Finding[] }} */
	const report = JSON.parse(stdout);
	for (const id of COMPOSITION_RULES) assert.ok(report.rules.includes(id), id);
	assert.deepEqual(Object.keys(report.findings[0]), ['file', 'line', 'column', 'rule', 'severity', 'message']);
	const composed = report.findings.filter((f) => COMPOSITION_RULES.has(f.rule));
	assert.equal(composed.length, CASES.length);
	assert.ok(composed.every((f) => !f.file.endsWith('-ok.svelte')));
});

test('cli --disable of composition rules is refused, so it cannot turn the fixtures green', async () => {
	const all = [...COMPOSITION_RULES].join(',');
	const blanket = await cliRun(['--disable', all, DIR]);
	assert.equal(blanket.code, 2);
	assert.match(blanket.stderr, /composition rules cannot be disabled/);
	assert.equal((await cliRun([`--disable=page-inset`, `${DIR}/inset-scoped.svelte`])).code, 2);
});

test('cli --config extends the managed components; a bad config is a usage error', async () => {
	const config = `${DIR}/wrappers.config.json`;
	const withConfig = await cliRun(['--json', '--config', config, `${DIR}/not-kit.svelte`]);
	assert.equal(withConfig.code, 1);
	const rules = JSON.parse(withConfig.stdout).findings.map((/** @type {{ rule: string }} */ f) => f.rule);
	assert.ok(rules.includes('page-inset') && rules.includes('duplicate-action-id'), rules.join());
	assert.equal((await cliRun([`--config=${DIR}/missing.json`, DIR])).code, 2);
	assert.equal((await cliRun(['--config', `${DIR}/bad.config.json`, DIR])).code, 2);
});

test('svelte:component aliases, extra kit sources and extra action props are followed', async () => {
	const dynamic = `<script>
	import { DetailHeader } from '@dorsk/tsumikit';
	const H = DetailHeader;
</script>

<svelte:component this={H} title="A" secondary={[{ id: 'a' }, { id: 'a' }]} />
`;
	assert.deepEqual((await lint('dynamic.svelte', dynamic)).map((f) => `${f.rule} ${f.line}`), ['duplicate-action-id 6']);
	const local = `<script>
	import { DetailHeader } from '$lib/kit';
</script>

<DetailHeader title="A" actions={[{ id: 'a' }, { id: 'a' }]} />
`;
	assert.deepEqual(await lint('local.svelte', local), []);
	const options = { composition: resolveComposition({ sources: ['$lib/kit'], actionProps: ['actions'] }) };
	assert.deepEqual((await lint('local.svelte', local, options)).map((f) => `${f.rule} ${f.line}`), ['duplicate-action-id 5']);
});
