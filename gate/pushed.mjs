import { execFileSync } from 'node:child_process';
import { isAbsolute, join, relative, sep } from 'node:path';
import { growth, parseBaseline, scopeAllowances } from './baseline.mjs';

const ZERO = /^0+$/;

/**
 * Lines git gives a pre-push hook on stdin: `<local ref> <local sha> <remote ref> <remote sha>`.
 * @param {string} text
 */
export function parsePrePush(text) {
	return text
		.split('\n')
		.map((l) => l.trim().split(/\s+/))
		.filter((p) => p.length === 4)
		.map(([localRef, localSha, remoteRef, remoteSha]) => ({ localRef, localSha, remoteRef, remoteSha }))
		.filter((p) => !ZERO.test(p.localSha));
}

/** @param {string} cwd @param {string[]} args */
function git(cwd, args) {
	return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

/** @param {string} cwd */
export function gitTop(cwd) {
	return git(cwd, ['rev-parse', '--show-toplevel']).trim();
}

/**
 * Files whose working-tree content differs from the commit: tracked changes, staged or not, and untracked files.
 * @param {string} top
 * @param {string} sha
 * @returns {Set<string>}
 */
export function differing(top, sha) {
	const changed = git(top, ['diff', '--name-only', '-z', '--no-renames', sha, '--']).split('\0');
	const untracked = git(top, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0');
	return new Set([...changed, ...untracked].filter(Boolean).map((f) => join(top, f)));
}

/** @param {string} top @param {string} rev */
function exists(top, rev) {
	try {
		git(top, ['cat-file', '-e', `${rev}^{tree}`]);
		return true;
	} catch {
		return false;
	}
}

/**
 * The commit the pushed baseline is compared with: what the remote has, else where the branch left the default branch.
 * @param {string} top
 * @param {{ localSha: string, remoteSha: string }} line
 */
export function baseOf(top, line) {
	if (!ZERO.test(line.remoteSha) && exists(top, line.remoteSha)) return line.remoteSha;
	for (const ref of ['refs/remotes/origin/HEAD', 'refs/remotes/origin/main', 'refs/remotes/origin/master']) {
		if (!exists(top, ref)) continue;
		try {
			return git(top, ['merge-base', line.localSha, ref]).trim();
		} catch {}
	}
	return null;
}

/** @param {string} top @param {string} rev @param {string} file absolute */
export function baselineAt(top, rev, file) {
	const path = relative(top, file).split(sep).join('/');
	let text;
	try {
		text = git(top, ['show', `${rev}:${path}`]);
	} catch {
		return null;
	}
	return parseBaseline(JSON.parse(text), `${path} at ${rev.slice(0, 12)}`);
}

/**
 * Proves a check of the working tree is a check of each pushed commit: none of the files the check read differ.
 * @param {{
 *   cwd: string,
 *   lines: ReturnType<typeof parsePrePush>,
 *   inputs: string[],
 *   before: Map<string, Set<string>>,
 *   baseline?: string,
 * }} o
 * @returns {{ problems: string[], notes: string[] }}
 */
export function verifyPushed({ cwd, lines, inputs, before, baseline }) {
	const top = gitTop(cwd);
	/** @type {string[]} */
	const problems = [];
	/** @type {string[]} */
	const notes = [];
	const inTree = inputs.filter((f) => isAbsolute(f) && f.startsWith(top + sep));
	for (const line of lines) {
		const after = differing(top, line.localSha);
		const dirty = new Set([...(before.get(line.localSha) ?? []), ...after]);
		const stale = inTree.filter((f) => dirty.has(f)).map((f) => relative(top, f));
		if (stale.length) {
			problems.push(
				`${line.localRef} (${line.localSha.slice(0, 12)}): the working tree differs from the pushed commit in ${stale.length} file${stale.length > 1 ? 's' : ''} the check read: ${stale.slice(0, 8).join(', ')}${stale.length > 8 ? ', …' : ''}. Commit or stash them (git stash -u) and push again.`
			);
		}
		if (!baseline) continue;
		const base = baseOf(top, line);
		if (!base) {
			notes.push(`${line.localRef}: no remote commit to compare the baseline with`);
			continue;
		}
		const old = baselineAt(top, base, baseline);
		const next = baselineAt(top, line.localSha, baseline);
		if (!next) {
			if (old) notes.push(`${line.localRef}: the baseline is removed`);
			continue;
		}
		if (!old) {
			notes.push(`${line.localRef}: baseline introduced with ${next.findings.length} entr${next.findings.length === 1 ? 'y' : 'ies'}`);
			continue;
		}
		for (const g of growth(old, next)) problems.push(`${line.localRef}: baseline grows over ${base.slice(0, 12)}: ${g}`);
		for (const a of scopeAllowances(old.scope, next.scope)) notes.push(`${line.localRef}: ${a}`);
	}
	return { problems, notes };
}
