import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runCheck } from '../gate/check.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAKE = join(REPO, 'tests/fixtures/design-gate/fake-cssdiff.mjs');
const CLI = join(REPO, 'gate/check-cli.mjs');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-mutation-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

const env = () => {
	const e = { ...process.env };
	for (const k of Object.keys(e)) if (k.startsWith('FAKE_CSSDIFF')) delete e[k];
	return { ...e, CSSDIFF_BIN: FAKE };
};

/** @param {{ label?: boolean, duplicate?: boolean, contrast?: boolean, lint?: boolean }} m */
function page(m) {
	const nav = m.label ? 'Recently played albums and playlists' : 'Recent';
	const tracks = m.duplicate
		? `{#each tracks as t}<Text>{t}</Text><Button onclick={() => play(t)}>Play</Button>{/each}`
		: `<ul>{#each tracks as t}<li><Text>{t}</Text><Button onclick={() => play(t)}>Play</Button></li>{/each}</ul>`;
	const note = m.contrast ? 'color:#777777;background-color:#888888' : 'color:#111111;background-color:#ffffff';
	return `<script lang="ts">
	import { Button, DetailHeader, PageShell, Text } from '@dorsk/tsumikit';
	let { tracks, play }: { tracks: string[]; play: (t: string) => void } = $props();
</script>

<nav aria-label="Sections"><a href="/albums">Albums</a> <a href="/recent">${nav}</a></nav>
<PageShell as="main">
	<DetailHeader title="Night drive" primary={{ id: 'play', label: 'Play album', onselect: () => play('all') }} />
	${tracks}
	<!-- tsumikit-lint-ignore no-raw-color -- the fake cssdiff measures contrast from inline colours -->
	<p style="${note}">Liner notes</p>
	${m.lint ? '<button type="button">Raw</button>' : ''}
</PageShell>
`;
}

describe('tsumikit-check: mutation', () => {
	test('a clipped nav label, a duplicated action, a contrast failure and a lint violation fail one run; fixing them passes', () => {
		const dir = join(TMP, 'app');
		mkdirSync(join(dir, 'views'), { recursive: true });
		writeFileSync(join(dir, 'fixture.js'), "export default { tracks: ['Intro', 'Coast', 'Outro'], play: () => {} };\n");
		writeFileSync(
			join(dir, 'manifest.mjs'),
			`export default ${JSON.stringify({
				vite: join(REPO, 'vite.config.ts'),
				css: [join(REPO, 'src/lib/styles/app.css')],
				baseTheme: 'dark',
				entries: [{ id: 'album', view: './views/Album.svelte', fixture: './fixture.js' }]
			})};\n`
		);
		writeFileSync(
			join(dir, 'check.config.mjs'),
			`export default ${JSON.stringify({ manifest: './manifest.mjs', out: './out', themes: ['dark'], lint: { paths: ['./views'] }, cssdiff: { requireContrastCoverage: 100 } })};\n`
		);
		const run = () => spawnSync(process.execPath, [CLI, '--config', join(dir, 'check.config.mjs'), '--json'], { env: env(), encoding: 'utf8' });

		writeFileSync(join(dir, 'views/Album.svelte'), page({ label: true, duplicate: true, contrast: true, lint: true }));
		const bad = run();
		assert.equal(bad.status, 1, bad.stderr);
		const report = JSON.parse(bad.stdout);
		/** @type {import('../gate/check.mjs').Finding[]} */
		const all = report.stages.flatMap((/** @type {any} */ s) => s.findings);
		const named = (/** @type {(f: import('../gate/check.mjs').Finding) => boolean} */ p) => all.filter(p);
		assert.ok(
			named((f) => f.rule === 'single-line' && f.role === 'nav label' && f.page === 'phone/album.dark.html' && f.message === 'wraps onto 2 lines').length,
			'the long nav label'
		);
		assert.ok(named((f) => f.rule === 'repeated-action' && f.message === '"Play" 3 times, max 1' && f.measured === 3).length, 'the duplicated action');
		assert.ok(named((f) => f.rule === 'contrast' && /^1\.\d\d:1, needs 4\.5:1$/.test(f.message) && /p$/.test(String(f.element))).length, 'the contrast failure');
		assert.ok(named((f) => f.stage === 'lint' && f.rule === 'no-raw-control' && f.file === 'views/Album.svelte').length, 'the lint violation');
		assert.deepEqual(
			[...new Set(all.filter((f) => f.severity === 'error').map((f) => f.rule))].sort(),
			['contrast', 'no-raw-control', 'repeated-action', 'single-line']
		);

		writeFileSync(join(dir, 'views/Album.svelte'), page({}));
		const good = run();
		assert.equal(good.status, 0, JSON.stringify(JSON.parse(good.stdout).stages.filter((/** @type {any} */ s) => s.status !== 'pass'), null, 1));
		assert.deepEqual(JSON.parse(good.stdout).stages.flatMap((/** @type {any} */ s) => s.findings), []);
	});

	test('the {#each} duplicate tsumikit-lint cannot see is caught by the rendered constraints', async () => {
		const dir = join(TMP, 'loops');
		mkdirSync(dir, { recursive: true });
		writeFileSync(
			join(dir, 'manifest.mjs'),
			`export default ${JSON.stringify({
				vite: join(REPO, 'vite.config.ts'),
				css: [join(REPO, 'src/lib/styles/app.css')],
				baseTheme: 'dark',
				entries: [
					{
						id: 'loops',
						view: join(REPO, 'tests/fixtures/lint/composition/loops-silent.svelte'),
						props: { tracks: [{ title: 'Intro' }, { title: 'Coast' }, { title: 'Outro' }], extra: [], gutter: '' },
						viewports: ['phone']
					}
				]
			})};\n`
		);
		const r = await runCheck(
			{ manifest: './manifest.mjs', out: join(dir, 'out'), themes: ['dark'], lint: { paths: [join(REPO, 'tests/fixtures/lint/composition/loops-silent.svelte')] } },
			{ dir, env: env() }
		);
		const lint = r.stages.find((s) => s.stage === 'lint');
		assert.ok(!lint?.findings.some((f) => f.rule === 'duplicate-action-id' && f.line === 8), 'lint does not see the loop');
		const repeated = r.stages.find((s) => s.stage === 'layout:phone')?.findings.filter((f) => f.rule === 'repeated-action' && f.message.startsWith('"Play"')) ?? [];
		assert.deepEqual(
			repeated.map((f) => [f.message, f.role, f.selector]),
			[['"Play" 3 times, max 1', 'page actions', 'main, [data-tsu=PageShell], dialog']]
		);
		assert.equal(r.ok, false);
	});
});
