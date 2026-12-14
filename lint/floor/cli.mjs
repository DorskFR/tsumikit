#!/usr/bin/env node
import { join, relative } from 'node:path';
import { findingKey, loadConfig, readBaseline, RULES, runFloor, writeBaseline } from './run.mjs';
import { readStamp, treeHash, writeStamp } from './stamp.mjs';

const HELP = `tsumikit-floor [run] [options]     open every configured page in a browser and check the design floor
tsumikit-floor verify [--rev <commit>] [--since <commit>]
                                        exit 0 only if the last passing run covers this exact UI source,
                                        or if that source is the same at --rev and --since
tsumikit-floor rules                    list the rules

Reads ./floor.config.mjs:

  export default {
    base: 'http://localhost:5173',
    sources: ['src'],
    pages: [
      { name: 'home', path: '/' },
      { name: 'player', path: '/library', steps: async (page) => { await page.click('[data-journey="play"]'); } }
    ],
    regions: '.example',          // optional: each match is its own page for action-rows, control-mix,
                                  // row-height and duplicate-title
    allowShowcase: false          // true lets [data-floor-showcase="<reason>"] regions (and "showcase":
                                  // [{ selector, reason }]) show busy states and variant rows; they are
                                  // listed in the output
  };

Every page is checked at phone (390x844) and desktop (1440x900). A finding fails the run unless its
key is in ./floor-baseline.json. A full run with nothing new writes .floor/stamp.json, which
"verify" compares with the files under "sources"; put "tsumikit-floor verify --rev <sha>" in the
pre-push hook.

Options:
  --config <file>     default ./floor.config.mjs
  --base <url>        override the configured base url
  --page <name>       only this page (repeatable, comma-separated); writes no stamp
  --viewport <name>   only this viewport (repeatable, comma-separated); writes no stamp
  --accept <reason>   add every new finding to the baseline with this reason
  --prune             drop baseline entries a full run no longer finds
  --snapshots         also write .floor/snap/<page>-<viewport>.html: the rendered DOM with its CSS
                      inlined and no scripts, for tools that read static HTML (cssdiff layout, tokens)
  --json              machine-readable output
  -h, --help          show this help
`;

/** @param {string[]} argv */
function parseArgs(argv) {
	/** @type {{ command: string, config: string, base?: string, pages: string[], viewports: string[], accept?: string, rev?: string, since?: string, snapshots: boolean, prune: boolean, json: boolean, help: boolean }} */
	const opts = { command: 'run', config: 'floor.config.mjs', pages: [], viewports: [], snapshots: false, prune: false, json: false, help: false };
	const list = (/** @type {string} */ value) => value.split(',').map((s) => s.trim()).filter(Boolean);
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		const next = () => {
			if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
			return argv[++i];
		};
		if (i === 0 && ['run', 'verify', 'rules'].includes(arg)) opts.command = arg;
		else if (arg === '--config') opts.config = next();
		else if (arg === '--base') opts.base = next();
		else if (arg === '--page') opts.pages.push(...list(next()));
		else if (arg === '--viewport') opts.viewports.push(...list(next()));
		else if (arg === '--accept') opts.accept = next();
		else if (arg === '--rev') opts.rev = next();
		else if (arg === '--since') opts.since = next();
		else if (arg === '--snapshots') opts.snapshots = true;
		else if (arg === '--prune') opts.prune = true;
		else if (arg === '--json') opts.json = true;
		else if (arg === '-h' || arg === '--help') opts.help = true;
		else throw new Error(`unknown argument ${arg}`);
	}
	return opts;
}

/** @param {import('./run.mjs').FloorConfig} config */
function stampedPaths(config) {
	return [...(config.sources ?? ['src']), 'floor.config.mjs', 'floor-baseline.json'];
}

async function main() {
	let opts;
	try {
		opts = parseArgs(process.argv.slice(2));
	} catch (e) {
		process.stderr.write(`tsumikit-floor: ${/** @type {Error} */ (e).message}\n\n${HELP}`);
		return 2;
	}
	if (opts.help) {
		process.stdout.write(HELP);
		return 0;
	}
	if (opts.command === 'rules') {
		process.stdout.write(`${RULES.map((r) => `${r.id.padEnd(16)} ${r.description}`).join('\n')}\n`);
		return 0;
	}
	let loaded;
	try {
		loaded = await loadConfig(opts.config);
	} catch (e) {
		process.stderr.write(`tsumikit-floor: ${/** @type {Error} */ (e).message}\n`);
		return 2;
	}
	const { config, dir } = loaded;
	const unknownPages = opts.pages.filter((name) => !config.pages.some((p) => p.name === name));
	if (unknownPages.length) {
		process.stderr.write(`tsumikit-floor: no page named ${unknownPages.join(', ')} in ${opts.config}\n`);
		return 2;
	}
	const out = join(dir, '.floor');
	const stampFile = join(out, 'stamp.json');
	const baselineFile = join(dir, 'floor-baseline.json');

	if (opts.command === 'verify') {
		const stamp = readStamp(stampFile);
		const tree = treeHash(dir, stampedPaths(config), opts.rev);
		if (opts.rev && opts.since) {
			let before;
			try {
				before = treeHash(dir, stampedPaths(config), opts.since);
			} catch {}
			if (before === tree) {
				process.stdout.write('floor: UI source unchanged\n');
				return 0;
			}
		}
		if (stamp?.tree === tree) {
			process.stdout.write(`floor: passed on ${stamp.at} for this UI source\n`);
			return 0;
		}
		process.stderr.write(
			`floor: ${stamp ? 'the UI source changed since the last passing run' : 'no passing run recorded'}.\n` +
				`Start the app with data at ${config.base} and run: npx tsumikit-floor\n` +
				'It opens every page at phone and desktop size, lists what is broken and writes screenshots to .floor/shots/.\n'
		);
		return 1;
	}

	let result;
	try {
		result = await runFloor(config, {
			dir,
			out,
			base: opts.base,
			pages: opts.pages,
			viewports: opts.viewports,
			snapshots: opts.snapshots,
			log: opts.json ? undefined : (line) => process.stderr.write(`${line}\n`)
		});
	} catch (e) {
		process.stderr.write(`tsumikit-floor: ${/** @type {Error} */ (e).message}\n`);
		return 2;
	}

	let accepted = readBaseline(baselineFile);
	const known = new Set(accepted.map((a) => a.key));
	const fresh = result.findings.filter((f) => !known.has(findingKey(f)));
	const seen = new Set(result.findings.map(findingKey));
	const gone = result.full ? accepted.filter((a) => !seen.has(a.key)) : [];

	if (opts.accept && fresh.length) {
		const added = new Set();
		for (const f of fresh) {
			const key = findingKey(f);
			if (added.has(key)) continue;
			added.add(key);
			accepted.push({ key, reason: opts.accept });
		}
	}
	const pruned = opts.prune && gone.length > 0;
	if (pruned) accepted = accepted.filter((a) => seen.has(a.key));
	if ((opts.accept && fresh.length) || pruned) writeBaseline(baselineFile, accepted);
	const failing = opts.accept ? [] : fresh;

	if (opts.json) {
		process.stdout.write(
			`${JSON.stringify({ errorCount: failing.length, known: result.findings.length - fresh.length, fixed: gone.length, findings: fresh, showcases: result.showcases }, null, 2)}\n`
		);
	} else {
		const hints = new Map(RULES.map((r) => [r.id, r.hint]));
		/** @type {Map<string, import('./run.mjs').Finding[]>} */
		const groups = new Map();
		for (const f of result.findings) {
			const id = `${f.page} [${f.viewport}]`;
			groups.set(id, [...(groups.get(id) ?? []), f]);
		}
		const lines = [];
		for (const [id, list] of groups) {
			const shown = list.map((f, i) => ({ f, n: i + 1 })).filter(({ f }) => !known.has(findingKey(f)));
			if (shown.length === 0) continue;
			lines.push(`${id}  ${relative(process.cwd(), join(out, 'shots', `${list[0].page}-${list[0].viewport}.png`))}`);
			for (const { f, n } of shown) lines.push(`  ${String(n).padStart(2)}  ${f.rule.padEnd(16)} ${f.message}`);
		}
		if (result.showcases.length) {
			lines.push('', `${result.showcases.length} showcase region${result.showcases.length === 1 ? '' : 's'} (stuck-busy, action-rows and control-mix not checked):`);
			for (const s of result.showcases) lines.push(`  ${s.page} [${s.viewport}] ${s.region}: ${s.busy} busy, ${s.reason}`);
		}
		const rules = [...new Set(fresh.map((f) => f.rule))];
		if (rules.length && !opts.accept) {
			lines.push('', 'How to fix:');
			for (const rule of rules) lines.push(`  ${rule.padEnd(16)} ${hints.get(rule)}`);
		}
		const knownCount = result.findings.length - fresh.length;
		lines.push(
			'',
			`${failing.length} new finding${failing.length === 1 ? '' : 's'} on ${result.pages} page${result.pages === 1 ? '' : 's'} x ${result.viewports.join(', ')}` +
				(opts.accept && fresh.length ? `, ${fresh.length} accepted into the baseline` : '') +
				(knownCount ? `, ${knownCount} in the baseline` : '') +
				(pruned ? `, ${gone.length} fixed and removed from the baseline` : '') +
				(gone.length && !pruned ? `, ${gone.length} in the baseline no longer found (--prune removes them)` : '')
		);
		process.stdout.write(`${lines.join('\n')}\n`);
	}

	if (failing.length) return 1;
	if (result.full) {
		writeStamp(stampFile, {
			tree: treeHash(dir, stampedPaths(config)),
			at: new Date().toISOString(),
			pages: result.pages,
			viewports: result.viewports
		});
		if (!opts.json) process.stdout.write('floor: pass recorded in .floor/stamp.json\n');
	} else if (!opts.json) process.stdout.write('floor: partial run, no stamp written\n');
	return 0;
}

process.exitCode = await main();
