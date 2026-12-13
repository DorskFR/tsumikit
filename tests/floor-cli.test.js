import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cli = fileURLToPath(new URL('../lint/floor/cli.mjs', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/floor/', import.meta.url));
const PLAYWRIGHT = 'playwright';

async function canLaunch() {
	try {
		const { chromium } = await import(PLAYWRIGHT);
		await (await chromium.launch()).close();
		return true;
	} catch {
		return false;
	}
}

const skip = (await canLaunch()) ? false : 'playwright chromium cannot launch';

/**
 * @param {string} cwd
 * @param {string[]} args
 */
async function floor(cwd, args) {
	try {
		const { stdout, stderr } = await run(process.execPath, [cli, ...args], { cwd });
		return { code: 0, stdout, stderr };
	} catch (err) {
		const e = /** @type {import('node:child_process').ExecFileException & { stdout: string, stderr: string }} */ (err);
		return { code: e.code, stdout: e.stdout, stderr: e.stderr };
	}
}

/**
 * @param {string} dir
 * @param {number} port
 * @param {string} file
 */
const writeConfig = (dir, port, file) =>
	writeFile(
		join(dir, 'floor.config.mjs'),
		`export default { base: 'http://127.0.0.1:${port}', sources: ['src'], viewports: ['phone'], pages: [{ name: 'album', path: '/${file}' }] };\n`
	);

test('run fails on new findings, accepts them into a baseline, stamps a full pass, and verify follows the source', { skip }, async () => {
	const server = createServer(async (req, res) => {
		try {
			res.setHeader('content-type', 'text/html');
			res.end(await readFile(join(fixtures, (req.url ?? '/').slice(1))));
		} catch {
			res.statusCode = 404;
			res.end();
		}
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
	const dir = await mkdtemp(join(tmpdir(), 'floor-cli-'));
	/** @param {string[]} args */
	const git = (args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
	try {
		git(['init', '-q']);
		await mkdir(join(dir, 'src'));
		await writeFile(join(dir, 'src/app.css'), 'body { margin: 0; }\n');
		await writeFile(join(dir, '.gitignore'), '.floor/\n');
		await writeConfig(dir, port, 'album-bad.html');

		const missing = await floor(dir, ['verify']);
		assert.equal(missing.code, 1);
		assert.match(missing.stderr, /no passing run recorded/);
		assert.match(missing.stderr, /npx tsumikit-floor/);

		const bad = await floor(dir, []);
		assert.equal(bad.code, 1);
		assert.match(bad.stdout, /album \[phone\] {2}\.floor\/shots\/album-phone\.png/);
		assert.match(bad.stdout, /action-rows\s+4 stacked rows of buttons/);
		assert.match(bad.stdout, /How to fix:\n\s+action-rows\s+keep one primary action/);
		assert.match(bad.stdout, /3 new findings on 1 page x phone/);
		assert.ok(existsSync(join(dir, '.floor/shots/album-phone.png')));
		assert.ok(!existsSync(join(dir, '.floor/stamp.json')));

		const json = await floor(dir, ['--json']);
		assert.equal(json.code, 1);
		assert.equal(JSON.parse(json.stdout).errorCount, 3);

		const accepted = await floor(dir, ['--accept', 'legacy album header']);
		assert.equal(accepted.code, 0);
		assert.match(accepted.stdout, /0 new findings.*3 accepted into the baseline/);
		const baseline = JSON.parse(await readFile(join(dir, 'floor-baseline.json'), 'utf8'));
		assert.equal(baseline.accepted.length, 3);
		assert.ok(baseline.accepted.every((/** @type {{ key: string, reason: string }} */ a) => a.reason === 'legacy album header' && a.key.startsWith('album|phone|')));
		assert.ok(baseline.accepted.some((/** @type {{ key: string }} */ a) => a.key === 'album|phone|action-rows|stack 1'));

		const again = await floor(dir, []);
		assert.equal(again.code, 0);
		assert.match(again.stdout, /0 new findings on 1 page x phone, 3 in the baseline/);
		assert.match(again.stdout, /pass recorded/);
		assert.equal((await floor(dir, ['verify'])).code, 0);

		git(['add', '-A']);
		const tree = git(['write-tree']);
		assert.equal((await floor(dir, ['verify', '--rev', tree])).code, 0);

		await writeFile(join(dir, 'src/app.css'), 'body { margin: 1px; }\n');
		const stale = await floor(dir, ['verify']);
		assert.equal(stale.code, 1);
		assert.match(stale.stderr, /the UI source changed since the last passing run/);
		assert.equal((await floor(dir, ['verify', '--rev', tree])).code, 0);
		git(['add', '-A']);
		const changed = git(['write-tree']);
		assert.equal((await floor(dir, ['verify', '--rev', changed])).code, 1);
		assert.equal((await floor(dir, ['verify', '--rev', changed, '--since', tree])).code, 1);
		const same = await floor(dir, ['verify', '--rev', changed, '--since', changed]);
		assert.equal(same.code, 0);
		assert.match(same.stdout, /UI source unchanged/);
		assert.equal((await floor(dir, ['verify', '--rev', changed, '--since', 'deadbeef'])).code, 1);

		const partial = await floor(dir, ['--page', 'album', '--snapshots']);
		assert.equal(partial.code, 0);
		const snap = await readFile(join(dir, '.floor/snap/album-phone.html'), 'utf8');
		assert.match(snap, /<style>[^<]*\.boxed \{/);
		assert.match(snap, /<h1>Mrs\. Doubtfire<\/h1>/);
		assert.doesNotMatch(snap, /<script/);
		assert.match(partial.stdout, /partial run, no stamp written/);
		assert.equal((await floor(dir, ['verify'])).code, 1);

		await writeConfig(dir, port, 'album-good.html');
		const kept = await floor(dir, []);
		assert.equal(kept.code, 0);
		assert.match(kept.stdout, /3 in the baseline no longer found \(--prune removes them\)/);
		assert.equal(JSON.parse(await readFile(join(dir, 'floor-baseline.json'), 'utf8')).accepted.length, 3);
		const fixed = await floor(dir, ['--prune']);
		assert.equal(fixed.code, 0);
		assert.match(fixed.stdout, /3 fixed and removed from the baseline/);
		assert.deepEqual(JSON.parse(await readFile(join(dir, 'floor-baseline.json'), 'utf8')).accepted, []);
		assert.equal((await floor(dir, ['verify'])).code, 0);

		const unknown = await floor(dir, ['--page', 'nope']);
		assert.equal(unknown.code, 2);
	} finally {
		server.close();
		await rm(dir, { recursive: true, force: true });
	}
});

test('the stamp works when the app lives in a subdirectory of the repo', { skip }, async () => {
	const server = createServer(async (req, res) => {
		res.setHeader('content-type', 'text/html');
		res.end(await readFile(join(fixtures, 'album-good.html')));
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
	const repo = await mkdtemp(join(tmpdir(), 'floor-sub-'));
	const dir = join(repo, 'ui');
	try {
		execFileSync('git', ['init', '-q'], { cwd: repo });
		await mkdir(join(dir, 'src'), { recursive: true });
		await writeFile(join(dir, 'src/app.css'), 'body { margin: 0; }\n');
		await writeFile(join(repo, '.gitignore'), '.floor/\n');
		await writeConfig(dir, port, 'album-good.html');
		const pass = await floor(dir, []);
		assert.equal(pass.code, 0, pass.stderr);
		assert.equal((await floor(dir, ['verify'])).code, 0);
		execFileSync('git', ['add', '-A'], { cwd: repo });
		const tree = execFileSync('git', ['write-tree'], { cwd: repo, encoding: 'utf8' }).trim();
		assert.equal((await floor(dir, ['verify', '--rev', tree])).code, 0);
		await writeFile(join(dir, 'src/app.css'), 'body { margin: 2px; }\n');
		assert.equal((await floor(dir, ['verify'])).code, 1);
	} finally {
		server.close();
		await rm(repo, { recursive: true, force: true });
	}
});

test('every page starts from a clean browser state', { skip }, async () => {
	const server = createServer((req, res) => {
		res.setHeader('content-type', 'text/html');
		res.end(
			req.url === '/first'
				? `<meta name="viewport" content="width=device-width"><h1>First</h1><script>localStorage.setItem('seen', '1')</script>`
				: `<meta name="viewport" content="width=device-width"><h1>Second</h1><script>if (localStorage.getItem('seen')) document.body.insertAdjacentHTML('beforeend', '<div style=width:900px;height:10px>leak</div>')</script>`
		);
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
	const dir = await mkdtemp(join(tmpdir(), 'floor-iso-'));
	try {
		execFileSync('git', ['init', '-q'], { cwd: dir });
		await writeFile(
			join(dir, 'floor.config.mjs'),
			`export default { base: 'http://127.0.0.1:${port}', sources: ['src'], viewports: ['phone'], pages: [{ name: 'first', path: '/first' }, { name: 'second', path: '/second' }] };\n`
		);
		const result = await floor(dir, []);
		assert.equal(result.code, 0, result.stdout);
	} finally {
		server.close();
		await rm(dir, { recursive: true, force: true });
	}
});

test('usage errors exit 2 and rules lists every rule', async () => {
	assert.equal((await floor(fixtures, ['--bogus'])).code, 2);
	assert.equal((await floor(fixtures, [])).code, 2);
	const rules = await floor(fixtures, ['rules']);
	assert.equal(rules.code, 0);
	assert.match(rules.stdout, /^action-rows\s+more than two rows made only of buttons/m);
});
