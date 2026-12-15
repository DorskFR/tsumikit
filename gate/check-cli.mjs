#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { failReasons, formatStage, loadCheckConfig, MIN_CSSDIFF, resolveWidths, runCheck, updateBaseline } from './check.mjs';
import { OutDirBusy } from './lock.mjs';
import { differing, gitTop, parsePrePush, verifyPushed } from './pushed.mjs';

const STDOUT = process.stdout.write.bind(process.stdout);
process.stdout.on('error', (e) => {
	if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EPIPE') throw e;
	process.exit(process.exitCode ?? 1);
});

/**
 * Resolves once the stream took `data`: process.exit drops whatever a pipe has not read yet.
 * @param {(chunk: string, cb: (err?: Error | null) => void) => boolean} out
 * @param {string} data
 */
const write = (out, data) => new Promise((done) => out(data, () => done(undefined)));

const HELP = `tsumikit-check [--config <file>] [--json] [--entries <ids>] [--full-sweep] [--no-cache] [--update-baseline] [--pushed]

One design gate for "npm run lint": runs tsumikit-lint, renders the manifest's views to static
pages (tsumikit-render), then cssdiff layout (phone: --device mobile; desktop: every kit breakpoint
and the pixel on each side, plus 320, 390, 768, 1280 and 1440) with the kit's constraints and yours,
and cssdiff tokens on them. Every stage reports, even when another fails; stages that need missing
input are "blocked". Exits 1 on any finding, error or blocked stage, naming every reason on the
last line (and in --json "reasons"); 2 on a usage or config error, or a run that could not finish
(the output directory busy past the wait, a crash), named on the last line too.

Pages whose HTML and CSS did not change since the last run, with the same cssdiff and arguments,
reuse that run's findings (they still count and still fail); the rest run in parallel shards.

Reads ./tsumikit.check.config.mjs:

  export default {
    manifest: 'design/manifest.mjs',
    out: '.tsumikit/render',
    themes: ['light', 'dark'],
    widths: 'breakpoints',             // or 'full' (320..1440:8), or a list / range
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
  --json              one JSON report on stdout instead of the streamed summary; every other line,
                      the render's and its Vite plugins' logs included, goes to stderr
  --entries <ids>     only these manifest entries: ids or globs, comma-separated (atoms.Button.*);
                      for local iteration, refused with --update-baseline and --pushed
  --full-sweep        desktop widths 320..1440 every 8px instead of the breakpoints (nightly)
  --no-cache          render every entry and run cssdiff on every page
  --update-baseline   write the baseline: the first one, or a smaller one after fixes; never a bigger one
  --pushed            for a git pre-push hook: reads the pushed refs on stdin, fails when a file the
                      check read differs from a pushed commit, or a pushed baseline grows
  -h, --help          show this help
`;

/** @param {string | undefined} spec @param {boolean} full */
function widthLabel(spec, full) {
	const { policy, widths } = resolveWidths(spec, full);
	return policy === 'custom' ? widths : `${policy} (${widths})`;
}

/** @param {string[]} argv */
function parseArgs(argv) {
	const opts = {
		config: 'tsumikit.check.config.mjs',
		json: false,
		help: false,
		update: false,
		pushed: false,
		fullSweep: false,
		cache: true,
		/** @type {string[]} */
		entries: []
	};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--config') {
			if (i + 1 >= argv.length) throw new Error('--config needs a value');
			opts.config = argv[++i];
		} else if (arg === '--entries' || arg.startsWith('--entries=')) {
			const value = arg === '--entries' ? argv[++i] : arg.slice('--entries='.length);
			const ids = (value ?? '').split(',').map((v) => v.trim()).filter(Boolean);
			if (!ids.length) throw new Error('--entries needs entry ids or globs');
			opts.entries.push(...ids);
		} else if (arg === '--full-sweep') opts.fullSweep = true;
		else if (arg === '--no-cache') opts.cache = false;
		else if (arg === '--json') opts.json = true;
		else if (arg === '--update-baseline') opts.update = true;
		else if (arg === '--pushed') opts.pushed = true;
		else if (arg === '-h' || arg === '--help') opts.help = true;
		else throw new Error(`unknown argument ${arg}`);
	}
	if (opts.update && opts.pushed) throw new Error('--update-baseline and --pushed do not go together');
	if (opts.entries.length && opts.update) throw new Error('--entries checks part of the manifest; --update-baseline needs a full run');
	if (opts.entries.length && opts.pushed) throw new Error('--entries checks part of the manifest; --pushed needs a full run');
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
		await write(STDOUT, HELP);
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
	if (opts.json) process.stdout.write = /** @type {typeof process.stdout.write} */ (/** @type {unknown} */ (process.stderr.write.bind(process.stderr)));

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
			`tsumikit-check: manifest ${config.manifest}${opts.entries.length ? ` (entries ${opts.entries.join(',')})` : ''}, themes ${(config.themes ?? ['manifest default']).join(',')}, widths ${widthLabel(config.widths, opts.fullSweep)}` +
				`, constraints kit defaults${config.cssdiff?.defaults === false ? ' off' : ''}${config.cssdiff?.config ? ` + ${config.cssdiff.config}` : ''}` +
				`${config.baseline ? `, baseline ${config.baseline}` : ''}${opts.pushed ? `, pushed ${lines.map((l) => `${l.localRef}@${l.localSha.slice(0, 12)}`).join(' ')}` : ''}\n`
		);
	}
	const start = performance.now();
	let result;
	try {
		result = await runCheck(config, {
			dir,
			file,
			entries: opts.entries,
			fullSweep: opts.fullSweep,
			cache: opts.cache,
			onStage: opts.json ? undefined : (r) => process.stdout.write(`${formatStage(r)}\n`),
			onWait: (h) => process.stderr.write(`tsumikit-check: waiting for the tsumikit-check run (pid ${h.pid}, since ${h.since}) using ${config.out ?? '.tsumikit/render'}\n`)
		});
	} catch (e) {
		const err = /** @type {Error} */ (e);
		if (!(err instanceof OutDirBusy)) process.stderr.write(`tsumikit-check: ${err.stack ?? err}\n`);
		const reason = String(err.message ?? err).split('\n')[0];
		const line = `design gate error: ${reason} in ${((performance.now() - start) / 1000).toFixed(1)}s\n`;
		if (opts.json) {
			process.stderr.write(line);
			await write(STDOUT, `${JSON.stringify({ ok: false, error: reason, reasons: [reason] }, null, 2)}\n`);
		} else await write(STDOUT, line);
		return 2;
	}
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
	const reasons = [
		...failReasons(result.stages.filter((r) => !(update?.ok && r.stage === 'baseline'))),
		...(update && !update.ok ? [`baseline update refused: ${update.message.split('\n')[0]}`] : []),
		...(pushed?.problems.length ? [`pushed content: ${pushed.problems.join('; ')}`] : [])
	];
	process.exitCode = ok ? 0 : 1;
	const line = `${ok ? 'design gate passed' : `design gate failed: ${reasons.join(' | ') || 'no reason recorded'}`} in ${((performance.now() - start) / 1000).toFixed(1)}s (inputs ${result.inputs.digest.slice(0, 12)})\n`;
	if (opts.json) {
		const { inputFiles: _, ...report } = result;
		process.stderr.write(line);
		await write(STDOUT, `${JSON.stringify({ ...report, ok, reasons: ok ? [] : reasons, ...(update ? { update } : {}), ...(pushed ? { pushed } : {}) }, null, 2)}\n`);
	} else await write(STDOUT, line);
	return ok ? 0 : 1;
}

process.exit(await main());
