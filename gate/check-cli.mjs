#!/usr/bin/env node
import { formatStage, loadCheckConfig, MIN_CSSDIFF, runCheck } from './check.mjs';

const HELP = `tsumikit-check [--config <file>] [--json]

One design gate for "npm run lint": runs tsumikit-lint, renders the manifest's views to static
pages (tsumikit-render), then cssdiff layout (phone: --device mobile; desktop: a width sweep) and
cssdiff tokens on them. Every stage reports, even when another fails; stages that need missing
input are "blocked". Exits 1 on any finding, error or blocked stage.

Reads ./tsumikit.check.config.mjs:

  export default {
    manifest: 'design/manifest.mjs',
    out: '.tsumikit/render',
    themes: ['light', 'dark'],
    widths: '320..1440:8',
    lint: { paths: ['src'] },
    cssdiff: {
      config: 'design/cssdiff.json',
      baseline: { phone: 'design/layout-phone.baseline.json', desktop: 'design/layout-desktop.baseline.json', tokens: 'design/tokens.baseline.json' },
      requireContrastCoverage: 100,
      scale: 'site'
    }
  };

cssdiff ${MIN_CSSDIFF} or newer is found through CSSDIFF_BIN, else PATH.

Options:
  --config <file>   default ./tsumikit.check.config.mjs
  --json            one JSON report on stdout instead of the streamed summary
  -h, --help        show this help
`;

/** @param {string[]} argv */
function parseArgs(argv) {
	const opts = { config: 'tsumikit.check.config.mjs', json: false, help: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--config') {
			if (i + 1 >= argv.length) throw new Error('--config needs a value');
			opts.config = argv[++i];
		} else if (arg === '--json') opts.json = true;
		else if (arg === '-h' || arg === '--help') opts.help = true;
		else throw new Error(`unknown argument ${arg}`);
	}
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
	const { config, dir } = loaded;
	if (!opts.json) {
		process.stdout.write(
			`tsumikit-check: manifest ${config.manifest}, themes ${(config.themes ?? ['manifest default']).join(',')}, widths ${config.widths ?? '320..1440:8'}` +
				`${config.cssdiff?.config ? `, constraints ${config.cssdiff.config}` : ''}` +
				`${config.cssdiff?.baseline ? `, baselines ${Object.values(config.cssdiff.baseline).join(',')}` : ''}\n`
		);
	}
	const start = performance.now();
	const result = await runCheck(config, {
		dir,
		onStage: opts.json ? undefined : (r) => process.stdout.write(`${formatStage(r)}\n`)
	});
	if (opts.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
	else {
		const bad = result.stages.filter((r) => r.status !== 'pass' && r.status !== 'skipped');
		process.stdout.write(
			`${result.ok ? 'design gate passed' : `design gate failed: ${bad.map((r) => `${r.stage} ${r.status}`).join(', ')}`} in ${((performance.now() - start) / 1000).toFixed(1)}s\n`
		);
	}
	return result.ok ? 0 : 1;
}

process.exit(await main());
