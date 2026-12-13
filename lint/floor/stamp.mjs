import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const GIT_MAX = 256 * 1024 * 1024;

/**
 * @param {string} cwd
 * @param {string[]} args
 * @param {string} [input]
 */
function git(cwd, args, input) {
	return execFileSync('git', args, { cwd, input, encoding: 'utf8', maxBuffer: GIT_MAX });
}

/** @param {string[]} lines */
function digest(lines) {
	return createHash('sha256').update(lines.sort().join('\n')).digest('hex');
}

/**
 * Hash of the files a floor run vouches for, as git blob ids, so the working tree and a commit
 * holding the same content give the same value.
 * @param {string} cwd
 * @param {string[]} paths
 * @param {string} [rev]
 */
export function treeHash(cwd, paths, rev) {
	if (rev) {
		const out = git(cwd, ['ls-tree', '-r', '-z', rev, '--', ...paths]);
		return digest(
			out
				.split('\0')
				.filter(Boolean)
				.map((entry) => {
					const [meta, path] = entry.split('\t');
					return `${meta.split(' ')[2]} ${path}`;
				})
		);
	}
	const files = git(cwd, ['ls-files', '-co', '--exclude-standard', '-z', '--', ...paths])
		.split('\0')
		.filter((f) => f && existsSync(join(cwd, f)));
	if (files.length === 0) return digest([]);
	const absolute = files.map((f) => join(cwd, f));
	const ids = git(cwd, ['hash-object', '--stdin-paths'], `${absolute.join('\n')}\n`).trim().split('\n');
	return digest(files.map((f, i) => `${ids[i]} ${f}`));
}

/** @param {string} file */
export function readStamp(file) {
	try {
		return /** @type {{ tree: string, at: string, pages: number, viewports: string[] }} */ (
			JSON.parse(readFileSync(file, 'utf8'))
		);
	} catch {
		return null;
	}
}

/**
 * @param {string} file
 * @param {{ tree: string, at: string, pages: number, viewports: string[] }} stamp
 */
export function writeStamp(file, stamp) {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, `${JSON.stringify(stamp, null, '\t')}\n`);
}
