import assert from 'node:assert/strict';
import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderSite } from '../../gate/render.mjs';

const FIX = fileURLToPath(new URL('../fixtures/design-gate', import.meta.url));

/** A cssdiff run on every page over cached renders: the fake cssdiff changes behaviour through env variables, which its cache does not see. */
export const FRESH = { cssdiff: false };

/**
 * Renders a manifest into `out` for every case that checks its pages. The render cache compares content, so a case
 * renders again whatever it changes.
 * @param {string} manifest
 * @param {string} out
 * @param {string[]} [themes]
 */
export async function renderOnce(manifest, out, themes) {
	const report = await renderSite({ manifest, out, themes });
	assert.deepEqual(report.errors, []);
	return out;
}

/**
 * The fixture app rendered once; returns a function that copies it, pages included.
 * @param {string} tmp
 */
export async function renderedApp(tmp) {
	const app = join(tmp, 'rendered-app');
	cpSync(FIX, app, { recursive: true });
	writeFileSync(join(app, 'app.css'), ':root { color: #111; }\n[data-theme="dark"] { color: #eee; }\n');
	await renderOnce(join(app, 'manifest-good.mjs'), join(app, 'out'));
	return (/** @type {string} */ name) => {
		const dir = join(tmp, name);
		cpSync(app, dir, { recursive: true });
		return dir;
	};
}
