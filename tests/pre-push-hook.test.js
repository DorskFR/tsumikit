import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const TMP = mkdtempSync(join(tmpdir(), 'tsu-pre-push-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

const REPO = join(TMP, 'repo');
const BIN = join(TMP, 'bin');
const LOG = join(TMP, 'ran.log');
const ZERO = '0'.repeat(40);

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
Object.assign(env, {
	PATH: `${BIN}:${env.PATH}`,
	GIT_CONFIG_GLOBAL: '/dev/null',
	GIT_CONFIG_NOSYSTEM: '1',
	GIT_AUTHOR_NAME: 'Test',
	GIT_AUTHOR_EMAIL: 'test@example.com',
	GIT_COMMITTER_NAME: 'Test',
	GIT_COMMITTER_EMAIL: 'test@example.com'
});

/** @param {string[]} args */
const git = (...args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8', env }).trim();
/** @param {string} file @param {string} body */
const script = (file, body) => writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

mkdirSync(join(REPO, '.githooks'), { recursive: true });
mkdirSync(BIN);
copyFileSync(new URL('../.githooks/pre-push', import.meta.url), join(REPO, '.githooks/pre-push'));
script(join(REPO, '.githooks/gate'), `echo gate >> '${LOG}'`);
script(join(BIN, 'npm'), `echo design >> '${LOG}'`);
script(join(BIN, 'gate-once'), 'shift 2\nexec "$@"');
git('init', '-q');
const tree = git('write-tree');
const released = git('commit-tree', tree, '-m', 'released');
const main = git('commit-tree', tree, '-p', released, '-m', 'main');
const local = git('commit-tree', tree, '-p', main, '-m', 'local');
git('update-ref', 'refs/remotes/origin/main', main);
git('tag', '-a', 'v1.0.0', '-m', 'v1.0.0', released);
const annotated = git('rev-parse', 'refs/tags/v1.0.0');

/** @param {string} ref @param {string} sha */
const line = (ref, sha) => `${sha === ZERO ? '(delete)' : ref} ${sha} ${ref} ${ZERO}\n`;

/** The checks the hook ran for these pushed refs. @param {string} input */
function ran(input) {
	rmSync(LOG, { force: true });
	const r = spawnSync(join(REPO, '.githooks/pre-push'), ['origin', 'url'], { cwd: REPO, input, env, encoding: 'utf8' });
	assert.equal(r.status, 0, r.stderr);
	return existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n') : [];
}

test('a push of tags on commits origin/main contains runs no check', () => {
	assert.notEqual(annotated, released);
	assert.deepEqual(ran(line('refs/tags/v1.0.0', annotated)), []);
	assert.deepEqual(ran(line('refs/tags/v1.0.0', annotated) + line('refs/tags/v1.1.0', main)), []);
});

test('every other push runs the gate, and leaves the design gate to CI', () => {
	const pushes = {
		'a tag on a commit origin/main lacks': line('refs/tags/v2.0.0', local),
		'one of two tags on such a commit': line('refs/tags/v1.1.0', main) + line('refs/tags/v2.0.0', local),
		'a branch on a commit of origin/main': line('refs/heads/fix', main),
		'a tag and a branch': line('refs/tags/v1.1.0', main) + line('refs/heads/main', local),
		'a tag deletion': line('refs/tags/v1.0.0', ZERO),
		'no ref': ''
	};
	for (const [name, input] of Object.entries(pushes)) assert.deepEqual(ran(input), ['gate'], name);
	git('update-ref', '-d', 'refs/remotes/origin/main');
	assert.deepEqual(ran(line('refs/tags/v1.1.0', main)), ['gate'], 'origin/main is unknown');
});
