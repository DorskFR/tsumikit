import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { modalPaths } from '../gate/check.mjs';
import { parse, querySelectorAll } from '../gate/html.mjs';
import { renderSite } from '../gate/render.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'design-gate-popover-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

test('a Menu rendered open is a static page: its panel shows its items, without the popover attribute, as a top-layer region', async () => {
	const r = await renderSite({ manifest: join(REPO, 'tests/design-gate/manifest.mjs'), out: TMP, cache: false, only: (id) => id === 'fixture.menu' });
	assert.deepEqual(r.errors, []);
	assert.deepEqual(r.entries.map((e) => [e.id, e.status]), [['fixture.menu', 'rendered']]);
	const html = readFileSync(join(TMP, 'phone/fixture.menu.dark.html'), 'utf8');
	const doc = parse(html);
	assert.equal(querySelectorAll(doc, '[popover]').length, 0);
	const panel = querySelectorAll(doc, '.pop-panel[data-open][data-tsu-modal]');
	assert.equal(panel.length, 1);
	assert.deepEqual(querySelectorAll(doc, '.pop-panel [role="menuitem"]').length, 3);
	assert.equal(modalPaths(html).length, 1);
});

test('without openPopovers, a Menu rendered open keeps its popover attribute and is no top-layer region', async () => {
	const manifest = join(TMP, 'manifest.mjs');
	writeFileSync(
		manifest,
		`export default { vite: ${JSON.stringify(join(REPO, 'vite.config.ts'))}, css: [${JSON.stringify(join(REPO, 'src/lib/styles/app.css'))}], baseTheme: 'dark', themes: ['dark'], entries: [{ id: 'plain', view: ${JSON.stringify(join(REPO, 'tests/design-gate/views/MenuOpen.svelte'))}, viewports: ['phone'] }] };\n`
	);
	const r = await renderSite({ manifest, out: join(TMP, 'plain'), cache: false });
	assert.deepEqual(r.errors, []);
	const doc = parse(readFileSync(join(TMP, 'plain/phone/plain.dark.html'), 'utf8'));
	assert.equal(querySelectorAll(doc, '.pop-panel[popover][data-open]').length, 1, 'rendered open, still a popover');
	assert.equal(querySelectorAll(doc, '[data-tsu-modal]').length, 0);
});
