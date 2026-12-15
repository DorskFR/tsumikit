#!/usr/bin/env node
import { relative } from 'node:path';
import { renderSite } from './render.mjs';

const HELP = `tsumikit-render --manifest <file> [options]

Renders every manifest entry with Svelte's server renderer through the app's own Vite config and
writes one static HTML page per entry x theme, with the app's CSS and local fonts, under
<out>/phone and <out>/desktop, ready for "cssdiff layout" and "cssdiff tokens".

Options:
  --manifest <file>   entries to render (.mjs, .js or .json)
  --out <dir>         output directory (default: the manifest's "out", else .tsumikit/render)
  --theme <id>        themes to render (repeatable, comma-separated; default: the manifest's, else light,dark)
  --no-cache          render every entry even when its inputs are unchanged
  --json              machine-readable report
  -h, --help          show this help

Exit status: 0 rendered, 1 an entry failed a check, 2 usage error.
`;

/** @param {string[]} argv */
function parseArgs(argv) {
	/** @type {{ manifest?: string, out?: string, themes: string[], cache: boolean, json: boolean, help: boolean }} */
	const opts = { themes: [], cache: true, json: false, help: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		const next = () => {
			if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
			return argv[++i];
		};
		if (arg === '--manifest') opts.manifest = next();
		else if (arg === '--out') opts.out = next();
		else if (arg === '--theme') opts.themes.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
		else if (arg === '--no-cache') opts.cache = false;
		else if (arg === '--json') opts.json = true;
		else if (arg === '-h' || arg === '--help') opts.help = true;
		else throw new Error(`unknown argument ${arg}`);
	}
	return opts;
}

async function main() {
	let opts;
	try {
		opts = parseArgs(process.argv.slice(2));
		if (!opts.help && !opts.manifest) throw new Error('--manifest is required');
	} catch (e) {
		process.stderr.write(`tsumikit-render: ${/** @type {Error} */ (e).message}\n\n${HELP}`);
		return 2;
	}
	if (opts.help) {
		process.stdout.write(HELP);
		return 0;
	}
	let report;
	try {
		report = await renderSite({
			manifest: /** @type {string} */ (opts.manifest),
			out: opts.out,
			themes: opts.themes.length ? opts.themes : undefined,
			cache: opts.cache,
			lock: {
				timeout: 900_000,
				onWait: (h) => process.stderr.write(`tsumikit-render: waiting for the run (pid ${h.pid}, since ${h.since}) using the output directory\n`)
			}
		});
	} catch (e) {
		process.stderr.write(`tsumikit-render: ${/** @type {Error} */ (e).message}\n`);
		return 2;
	}
	if (opts.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
	else {
		for (const e of report.errors) process.stdout.write(`${e.entry}: ${e.message}\n`);
		const pages = report.pages.phone.length + report.pages.desktop.length;
		process.stdout.write(
			`${report.rendered} rendered, ${report.cached} unchanged, ${report.skipped} skipped, ${report.errors.length} error${report.errors.length === 1 ? '' : 's'}; ${pages} page${pages === 1 ? '' : 's'} in ${relative(process.cwd(), report.out) || '.'}\n`
		);
	}
	return report.errors.length ? 1 : 0;
}

process.exitCode = await main();
