#!/usr/bin/env node
import { appendFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
if (process.env.FAKE_CSSDIFF_LOG) appendFileSync(process.env.FAKE_CSSDIFF_LOG, `${JSON.stringify(args)}\n`);
if (args[0] === '--version') {
	process.stdout.write(`cssdiff ${process.env.FAKE_CSSDIFF_VERSION ?? '0.14.0'}\n`);
	process.exit(0);
}
if (process.env.FAKE_CSSDIFF_SLEEP) await new Promise((r) => setTimeout(r, Number(process.env.FAKE_CSSDIFF_SLEEP)));
if (process.env.FAKE_CSSDIFF_GARBAGE) {
	process.stderr.write('cssdiff: panicked\n');
	process.exit(2);
}
const site = args[args.length - 1];
const list = (dir) =>
	readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? list(join(dir, f)).map((g) => `${f}/${g}`) : f.endsWith('.html') ? [f] : []));
const pages = list(site).slice(Number(process.env.FAKE_CSSDIFF_DROP ?? 0));
const fail = process.env.FAKE_CSSDIFF_FINDINGS === '1';
if (args[0] === 'tokens') {
	const findings = fail ? [{ kind: 'off-scale', category: 'spacing', value: '13px', elements: 2, page: pages[0], element: 'html > body > main' }] : [];
	process.stdout.write(JSON.stringify({ viewports: ['1440x900'], pages: pages.length, categories: [], findings, errors: [] }));
	process.exit(fail ? 1 : 0);
}
const finding = { rule: 'contrast', severity: 'error', element: 'html > body > main > p', path: '/html[1]/body[1]/main[1]/p[1]', subject: '1.94:1, needs 4.5:1', widths: [[390, 844]] };
process.stdout.write(
	JSON.stringify({ viewports: ['390x844'], pages: pages.map((page, i) => ({ page, findings: fail && i === 0 ? [finding] : [] })), errors: [] })
);
process.exit(fail ? 1 : 0);
