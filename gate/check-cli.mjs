#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { formatStage, loadCheckConfig, MIN_CSSDIFF, runCheck, updateBaseline } from './check.mjs';
import { differing, gitTop, parsePrePush, verifyPushed } from './pushed.mjs';

const HELP = `tsumikit-check [--config <file>] [--json] [--update-baseline] [--pushed]

One design gate for "npm run lint": runs tsumikit-lint, renders the manifest's views to static
pages (tsumikit-render), then cssdiff layout (phone: --device mobile; desktop: a width sweep) with
the kit's constraints and yours, and cssdiff tokens on them. Every stage reports, even when another
fails; stages that need missing input are "blocked". Exits 1 on any finding, error or blocked stage.

Reads ./tsumikit.check.config.mjs:

  export default {
    manifest: 'design/manifest.mjs',
    out: '.tsumikit/render',
    themes: ['light', 'dark'],
    widths: '320..1440:8',
    baseline: 'design/check-baseline.json',
    lint: { paths: ['src'] },
    cssdiff: {
      config: 'design/constraints.json',
      requireContrastCoverage: 100,
      scale: 'site'
    }
  };

cssdiff ${MIN_CSSDIFF} or newer is found through CSSDIFF_BIN, else PATH.

Options:
  --config <file>     default ./tsumikit.check.config.mjs
  --json              one JSON report on stdout instead of the streamed summary
  --update-baseline   write the baseline: the first one, or a smaller one after fixes; never a bigger one
  --pushed            for a git pre-push hook: reads the pushed refs on stdin, fails when a file the
                      check read differs from a pushed commit, or a pushed baseline grows
  -h, --help          show this help
`;

/** @param {string[]} argv */
function parseArgs(argv) {
	const opts = { config: 'tsumikit.check.config.mjs', json: false, help: false, update: false, pushed: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--config') {
			if (i + 1 >= argv.length) throw new Error('--config needs a value');
			opts.config = argv[++i];
		} else if (arg === '--json') opts.json = true;
		else if (arg === '--update-baseline') opts.update = true;
		else if (arg === '--pushed') opts.pushed = true;
		else if (arg === '-h' || arg === '--help') opts.help = true;
		else throw new Error(`unknown argument ${arg}`);
	}
	if (opts.update && opts.pushed) throw new Error('--update-baseline and --pushed do not go together');
	return opts;
}

async function main() {
	let opts;
	try {
		opts = parseArgs(process.argv.slice(2));
	} catch (e) {
		process.stderr.write(`tsumikit-check: ${/** @type {Error} */ (e).message}\n\n${HELP}`);
		return 2;
	}
	if (opts.help) {
		process.stdout.write(HELP);
		return 0;
	}
	let loaded;
	try {
		loaded = await loadCheckConfig(opts.config);
	} catch (e) {
		process.stderr.write(`tsumikit-check: ${/** @type {Error} */ (e).message}\n`);
		return 2;
	}
	const { config, dir, file } = loaded;
	const say = (/** @type {string} */ s) => process[opts.json ? 'stderr' : 'stdout'].write(s);

	/** @type {ReturnType<typeof parsePrePush>} */
	let lines = [];
	/** @type {Map<string, Set<string>>} */
	const before = new Map();
	if (opts.pushed) {
		lines = parsePrePush(readFileSync(0, 'utf8'));
		if (!lines.length) {
			say('tsumikit-check: nothing pushed to check\n');
			return 0;
		}
		try {
			const top = gitTop(dir);
			for (const l of lines) if (!before.has(l.localSha)) before.set(l.localSha, differing(top, l.localSha));
		} catch (e) {
			process.stderr.write(`tsumikit-check: --pushed needs a git checkout: ${/** @type {Error} */ (e).message.split('\n')[0]}\n`);
			return 2;
		}
	}

	if (!opts.json) {
		process.stdout.write(
			`tsumikit-check: manifest ${config.manifest}, themes ${(config.themes ?? ['manifest default']).join(',')}, widths ${config.widths ?? '320..1440:8'}` +
				`, constraints kit defaults${config.cssdiff?.defaults === false ? ' off' : ''}${config.cssdiff?.config ? ` + ${config.cssdiff.config}` : ''}` +
				`${config.baseline ? `, baseline ${config.baseline}` : ''}${opts.pushed ? `, pushed ${lines.map((l) => `${l.localRef}@${l.localSha.slice(0, 12)}`).join(' ')}` : ''}\n`
		);
	}
	const start = performance.now();
	const result = await runCheck(config, {
		dir,
		file,
		onStage: opts.json ? undefined : (r) => process.stdout.write(`${formatStage(r)}\n`)
	});
	let ok = result.ok;
	/** @type {{ ok: boolean, message: string } | null} */
	let update = null;
	if (opts.update) {
		update = updateBaseline(result);
		say(`${update.ok ? 'baseline' : 'baseline update refused'}: ${update.message}\n`);
		ok = update.ok;
	}
	/** @type {{ problems: string[], notes: string[] } | null} */
	let pushed = null;
	if (opts.pushed) {
		pushed = verifyPushed({ cwd: dir, lines, inputs: result.inputFiles, before, baseline: result.baseline.file ?? undefined });
		for (const n of pushed.notes) say(`pushed: ${n}\n`);
		for (const p of pushed.problems) say(`pushed: FAIL ${p}\n`);
		if (pushed.problems.length) ok = false;
	}
	if (opts.json) {
		const { inputFiles: _, ...report } = result;
		process.stdout.write(`${JSON.stringify({ ...report, ok, ...(update ? { update } : {}), ...(pushed ? { pushed } : {}) }, null, 2)}\n`);
	} else {
		const bad = result.stages.filter((r) => r.status !== 'pass' && r.status !== 'skipped' && !(update?.ok && r.stage === 'baseline'));
		process.stdout.write(
			`${ok ? 'design gate passed' : `design gate failed: ${[...bad.map((r) => `${r.stage} ${r.status}`), ...(pushed?.problems.length ? ['pushed content'] : [])].join(', ')}`} in ${((performance.now() - start) / 1000).toFixed(1)}s (inputs ${result.inputs.digest.slice(0, 12)})\n`
		);
	}
	return ok ? 0 : 1;
}

process.exit(await main());
