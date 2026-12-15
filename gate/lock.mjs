import { closeSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { join } from 'node:path';

export const LOCK_FILE = '.tsumikit-check.lock';
const UNREADABLE_STALE_MS = 10_000;

export class OutDirBusy extends Error {}

/** @param {string} file */
function age(file) {
	try {
		return Date.now() - statSync(file).mtimeMs;
	} catch {
		return 0;
	}
}

/** @param {number} pid */
function alive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return /** @type {NodeJS.ErrnoException} */ (e).code === 'EPERM';
	}
}

/**
 * Takes the output directory for one run: a second run on the same directory waits until the first is done,
 * and a lock left by a process that died, or one never written past creation, is taken over.
 * @param {string} out
 * @param {{ timeout: number, poll?: number, unreadableStale?: number, onWait?: (holder: { pid: number, since: string }) => void }} o
 * @returns {Promise<() => void>} releases the lock
 */
export async function lockOut(out, o) {
	mkdirSync(out, { recursive: true });
	const file = join(out, LOCK_FILE);
	const token = `${process.pid}:${Math.random().toString(36).slice(2)}`;
	const deadline = Date.now() + o.timeout;
	let told = false;
	for (;;) {
		try {
			const fd = openSync(file, 'wx');
			writeSync(fd, JSON.stringify({ pid: process.pid, token, since: new Date().toISOString() }));
			closeSync(fd);
			return () => {
				try {
					if (JSON.parse(readFileSync(file, 'utf8')).token === token) rmSync(file, { force: true });
				} catch {}
			};
		} catch (e) {
			if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EEXIST') throw e;
		}
		/** @type {{ pid?: number, since?: string } | null} */
		let holder = null;
		try {
			holder = JSON.parse(readFileSync(file, 'utf8'));
		} catch {}
		if (holder?.pid ? !alive(holder.pid) : age(file) > (o.unreadableStale ?? UNREADABLE_STALE_MS)) {
			rmSync(file, { force: true });
			continue;
		}
		if (Date.now() > deadline) {
			throw new OutDirBusy(`${out} is in use by another tsumikit-check or tsumikit-render (pid ${holder?.pid ?? 'unknown'}, since ${holder?.since ?? 'unknown'}); waited ${Math.round(o.timeout / 1000)}s`);
		}
		if (!told && holder?.pid) {
			told = true;
			o.onWait?.({ pid: holder.pid, since: holder.since ?? 'unknown' });
		}
		await new Promise((r) => setTimeout(r, o.poll ?? 200));
	}
}
