import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { auditFloor, listShowcases } from '../lint/floor/audit.mjs';
import { loadConfig } from '../lint/floor/run.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(REPO, 'tmp'), { recursive: true });
const TMP = mkdtempSync(join(REPO, 'tmp', 'floor-regions-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

const PLAYWRIGHT = 'playwright';
/** @returns {Promise<any>} */
async function chromium() {
	try {
		const { chromium } = await import(PLAYWRIGHT);
		await (await chromium.launch()).close();
		return chromium;
	} catch {
		return null;
	}
}
const browser = await chromium();
const skip = browser ? false : 'playwright chromium cannot launch';

const BASE = `<style>
body { margin: 0; font: 16px/1.4 sans-serif; }
button { font: inherit; height: 44px; padding: 0 16px; background: none; border: 0; }
.boxed { background: #ddd; border: 1px solid #999; }
.tall { height: 56px; }
svg { width: 20px; height: 20px; }
.example { padding: 0; }
.side { display: flex; gap: 16px; }
.spin { display: block; width: 20px; height: 20px; }
</style>`;
const ICON = '<svg viewBox="0 0 1 1"></svg>';

/**
 * @param {string} body
 * @param {Parameters<typeof auditFloor>[0]} [options]
 * @returns {Promise<{ findings: { rule: string, message: string }[], showcases: ReturnType<typeof listShowcases> }>}
 */
async function audit(body, options = {}) {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 1440, height: 900 } });
		await page.setContent(`<!doctype html><html><head>${BASE}</head><body>${body}</body></html>`);
		return { findings: await page.evaluate(auditFloor, options), showcases: await page.evaluate(listShowcases, options) };
	} finally {
		await instance.close();
	}
}

/** @param {{ findings: { rule: string }[] }} r @param {string} rule */
const count = (r, rule) => r.findings.filter((f) => f.rule === rule).length;

const ROWS = (/** @type {number} */ n, /** @type {string} */ tag) =>
	Array.from({ length: n }, (_, i) => `<div><button class="boxed">${tag} ${i}</button></div>`).join('');
const REGIONS = { regions: '.example' };

describe('floor regions: page-level rules per region', () => {
	test('action-rows: rows of two examples do not stack into one; rows inside one example still do', { skip }, async () => {
		const page = `<div class="example">${ROWS(2, 'A')}</div><div class="example">${ROWS(2, 'B')}</div>`;
		assert.equal(count(await audit(page), 'action-rows'), 1, 'one page: four stacked rows');
		assert.equal(count(await audit(page, REGIONS), 'action-rows'), 0);
		assert.equal(count(await audit(`<div class="example">${ROWS(3, 'A')}</div>${ROWS(1, 'Code')}`, REGIONS), 'action-rows'), 1);
	});

	test('action-rows: a toggle outside the examples does not stack with an example\'s rows', { skip }, async () => {
		const page = `<div class="example">${ROWS(2, 'Save')}</div><div><button class="boxed">Code · 01-Overview</button></div>`;
		assert.equal(count(await audit(page), 'action-rows'), 1);
		assert.equal(count(await audit(page, REGIONS), 'action-rows'), 0);
	});

	test('duplicate-title: one title per example passes; twice in one example fails', { skip }, async () => {
		const two = '<div class="example"><h2>Album title</h2></div><div class="example"><h2>Album title</h2></div>';
		assert.equal(count(await audit(two), 'duplicate-title'), 1);
		assert.equal(count(await audit(two, REGIONS), 'duplicate-title'), 0);
		assert.equal(count(await audit('<div class="example"><h2>Album title</h2><p>x</p><h2>Album title</h2></div>', REGIONS), 'duplicate-title'), 1);
	});

	test('row-height: controls of two examples side by side are not one row', { skip }, async () => {
		const page = '<div class="side"><div class="example"><button class="boxed">Small</button></div><div class="example"><button class="boxed tall">Large</button></div></div>';
		assert.equal(count(await audit(page), 'row-height'), 1);
		assert.equal(count(await audit(page, REGIONS), 'row-height'), 0);
		assert.equal(count(await audit('<div class="example side"><button class="boxed">Small</button><button class="boxed tall">Large</button></div>', REGIONS), 'row-height'), 1);
	});

	test('control-mix: a boxed icon button in one example and bare ones in another are not one group', { skip }, async () => {
		const page = `<div class="side"><div class="example"><button class="boxed" aria-label="A">${ICON}</button></div><div class="example"><button aria-label="B">${ICON}</button></div></div>`;
		assert.equal(count(await audit(page), 'control-mix'), 1);
		assert.equal(count(await audit(page, REGIONS), 'control-mix'), 0);
		assert.equal(count(await audit(`<div class="example side"><button class="boxed" aria-label="A">${ICON}</button><button aria-label="B">${ICON}</button></div>`, REGIONS), 'control-mix'), 1);
	});
});

describe('floor showcase: busy states shown on purpose', () => {
	const SPIN = '<span class="spin" data-tsu="Spinner"></span>';

	test('a marked region skips stuck-busy only when the config allows showcases, and is listed with its reason', { skip }, async () => {
		const page = `<div data-floor-showcase="loading states of the Spinner">${SPIN}${SPIN}</div>`;
		const allowed = await audit(page, { allowShowcase: true });
		assert.equal(count(allowed, 'stuck-busy'), 0);
		assert.deepEqual(allowed.showcases, [{ region: 'div', reason: 'loading states of the Spinner', busy: 2 }]);
		const app = await audit(page);
		assert.equal(count(app, 'stuck-busy'), 2, 'an app config does not allow the marker');
		assert.equal(count(app, 'showcase'), 1);
		assert.match(app.findings.find((f) => f.rule === 'showcase')?.message ?? '', /which this config does not allow/);
		assert.deepEqual(app.showcases, []);
	});

	test('a marker without a reason is a finding and skips nothing', { skip }, async () => {
		const r = await audit(`<div data-floor-showcase=" ">${SPIN}</div>`, { allowShowcase: true });
		assert.equal(count(r, 'stuck-busy'), 1);
		assert.equal(count(r, 'showcase'), 1);
		assert.match(r.findings.find((f) => f.rule === 'showcase')?.message ?? '', /without a reason/);
	});

	test('a showcase skips stuck-busy, action-rows and control-mix, and nothing else; config regions work like markers', { skip }, async () => {
		const page = `<div class="example">${SPIN}<button class="boxed"></button></div>`;
		const r = await audit(page, { allowShowcase: true, showcase: [{ selector: '.example', reason: 'demo example' }] });
		assert.equal(count(r, 'stuck-busy'), 0);
		assert.equal(count(r, 'unnamed-control'), 1);
		assert.deepEqual(r.showcases, [{ region: 'div.example', reason: 'demo example', busy: 1 }]);
		assert.equal(count(await audit(`<div>${SPIN}</div>${page}`, { allowShowcase: true, showcase: [{ selector: '.example', reason: 'demo' }] }), 'stuck-busy'), 1, 'outside the region it still counts');
	});

	test('a variant showcase may stack button rows and mix icon styles; the same rows elsewhere still fail', { skip }, async () => {
		const variants = `${ROWS(3, 'Size')}<div class="side"><button class="boxed" aria-label="A">${ICON}</button><button aria-label="B">${ICON}</button></div>`;
		const options = { regions: '.example', allowShowcase: true };
		const marked = await audit(`<div class="example" data-floor-showcase="button sizes and variants">${variants}</div>`, options);
		assert.deepEqual([count(marked, 'action-rows'), count(marked, 'control-mix')], [0, 0]);
		assert.deepEqual(marked.showcases, [{ region: 'div.example', reason: 'button sizes and variants', busy: 0 }]);
		const composition = await audit(`<div class="example">${variants}</div>`, options);
		assert.deepEqual([count(composition, 'action-rows'), count(composition, 'control-mix')], [1, 1]);
	});
});

describe('floor config', () => {
	/** @param {string} name @param {Record<string, unknown>} extra */
	const write = (name, extra) => {
		const file = join(TMP, `${name}.mjs`);
		writeFileSync(file, `export default ${JSON.stringify({ base: 'http://localhost:1', pages: [{ name: 'home', path: '/' }], ...extra })};\n`);
		return file;
	};

	test('declared showcases need allowShowcase and a reason; regions must be a selector', async () => {
		await assert.rejects(loadConfig(write('a', { showcase: [{ selector: '.x', reason: 'r' }] })), /"showcase" needs "allowShowcase: true"/);
		await assert.rejects(loadConfig(write('b', { allowShowcase: true, showcase: [{ selector: '.x', reason: ' ' }] })), /showcase "\.x" needs a "reason"/);
		await assert.rejects(loadConfig(write('c', { regions: '' })), /"regions" must be a selector/);
		const ok = await loadConfig(write('d', { regions: '.example__preview', allowShowcase: true, showcase: [{ selector: '.example__preview', reason: 'demo' }] }));
		assert.equal(ok.config.regions, '.example__preview');
	});
});

describe('floor: content scrolled out of its container', () => {
	test('a control scrolled out of view inside a scroll container is neither covered nor overlapped', { skip }, async () => {
		const page = (/** @type {string} */ overflow) =>
			`<div style="height:100px;overflow:${overflow}"><div style="height:300px"></div><button class="boxed">Hidden</button></div><div style="position:relative;height:400px;background:#eee">Below</div>`;
		assert.equal(count(await audit(page('visible')), 'overlap'), 1, 'without a scroll container the content below covers it');
		assert.equal(count(await audit(page('auto')), 'overlap'), 0);
	});
});
