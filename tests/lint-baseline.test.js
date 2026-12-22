import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../lint/cli.mjs', import.meta.url));
const raw = (/** @type {number} */ n) => `.a { ${'padding: 3px; '.repeat(n)}}\n`;

/** @param {(run: (...args: string[]) => { code: number | null, out: string }, put: (name: string, text: string) => void, read: () => any, dir: string) => void} body */
function inApp(body) {
	const dir = mkdtempSync(join(tmpdir(), 'tsu-lint-baseline-'));
	try {
		writeFileSync(join(dir, 'package.json'), '{}');
		body(
			(...args) => {
				const r = spawnSync(process.execPath, [CLI, '--baseline', 'base.json', ...args], { cwd: dir, encoding: 'utf8' });
				return { code: r.status, out: r.stdout + r.stderr };
			},
			(name, text) => writeFileSync(join(dir, name), text),
			() => JSON.parse(readFileSync(join(dir, 'base.json'), 'utf8')).findings,
			dir
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('recorded findings pass wherever they move, one more fails', () => {
	inApp((run, put, read) => {
		put('a.css', raw(2));
		assert.equal(run('--write-baseline', '.').code, 0);
		assert.deepEqual(read(), { 'a.css': { 'spacing-scale': 2 } });
		put('a.css', `\n\n${raw(2)}`);
		assert.equal(run('.').code, 0);
		put('a.css', raw(3));
		const more = run('.');
		assert.equal(more.code, 1);
		assert.match(more.out, /3 problems/);
		put('a.css', raw(2));
		put('b.css', raw(1));
		const other = run('.');
		assert.equal(other.code, 1);
		assert.match(other.out, /b\.css:1/);
		assert.doesNotMatch(other.out, /^a\.css:/m);
	});
});

test('a fixed finding fails until pruned, and pruning never adds', () => {
	inApp((run, put, read) => {
		put('a.css', raw(3));
		put('b.css', raw(1));
		run('--write-baseline', '.');
		put('a.css', raw(1));
		put('b.css', raw(2));
		assert.match(run('.').out, /a\.css {2}spacing-scale: 3 recorded, 1 left/);
		assert.equal(run('a.css').code, 1);
		assert.equal(run('--prune-baseline', '.').code, 1, 'b.css still has a new one');
		assert.deepEqual(read(), { 'a.css': { 'spacing-scale': 1 }, 'b.css': { 'spacing-scale': 1 } });
		assert.equal(run('a.css').code, 0);
	});
});

test('entries outside the run are kept, a deleted file is stale', () => {
	inApp((run, put, read, dir) => {
		put('a.css', raw(1));
		put('b.css', raw(1));
		run('--write-baseline', '.');
		put('a.css', raw(0));
		assert.equal(run('b.css').code, 0);
		assert.equal(run('--rule', 'motion', '.').code, 0);
		rmSync(join(dir, 'b.css'));
		assert.equal(run('--prune-baseline', '.').code, 0);
		assert.deepEqual(read(), {});
	});
});

test('a baseline is not overwritten, must exist and must be valid, and a parse error always fails', () => {
	inApp((run, put) => {
		put('a.css', raw(1));
		assert.equal(run('.').code, 2);
		put('bad.svelte', '<div>{#if}</div>');
		assert.equal(run('--write-baseline', '.').code, 1);
		assert.equal(run('--write-baseline', '.').code, 2);
		assert.equal(run('bad.svelte').code, 1);
		put('base.json', '{"version":1,"findings":{"a.css":{"spacing-scale":"many"}}}');
		assert.equal(run('.').code, 2);
	});
});
