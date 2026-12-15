import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

const files = () =>
	execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
		.split('\0')
		.filter(Boolean);

/** @param {string} file */
function isBaseline(file) {
	if (!file.endsWith('.json')) return false;
	if (/baseline/i.test(basename(file))) return true;
	let data;
	try {
		data = JSON.parse(readFileSync(join(REPO, file), 'utf8'));
	} catch {
		return false;
	}
	return !!data && typeof data === 'object' && Array.isArray(data.findings) && ('scope' in data || 'version' in data);
}

describe('Tsumikit passes its own gate with no baseline', () => {
	test('no baseline file is in the repo', () => {
		assert.deepEqual(files().filter(isBaseline), []);
	});

	test('the demo gate config names no baseline, and no script or hook records or accepts one', async () => {
		const config = (await import(join(REPO, 'tests/design-gate/check.config.mjs'))).default;
		assert.equal(config.baseline, undefined);
		assert.equal(config.cssdiff?.baseline, undefined);
		const runners = [JSON.stringify(JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')).scripts), readFileSync(join(REPO, '.githooks/pre-push'), 'utf8')];
		for (const text of runners) assert.doesNotMatch(text, /--(update-)?baseline|--accept|--prune/);
	});
});
