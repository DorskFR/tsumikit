import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { promisify } from 'node:util';
import { JSDOM } from 'jsdom';
import { page, server, styles } from './fixtures/composition/render.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);

const ssr = await server();
const dev = await server({ dev: true });
const css = await styles();
const { render, Page, Nested, CASES, WIDTHS, headerWidth } = ssr;

const doc = (/** @type {Record<string, unknown>} */ props) =>
	new JSDOM(`<!doctype html><body>${render(Page, { props }).body}</body>`).window.document;

test('every case renders its title once, as the only h1, and each action once with a unique (id, target)', () => {
	for (const c of CASES) {
		const d = doc({ name: c.name });
		const h1 = [...d.querySelectorAll('h1')];
		assert.equal(h1.length, 1, c.name);
		assert.equal(h1[0].textContent, c.title);
		assert.equal(d.body.textContent.split(c.title).length - 1, 1, `${c.name}: title text appears once`);

		const bar = /** @type {Element} */ (d.querySelector('[data-tsu="ActionBar"]'));
		const keys = [...bar.querySelectorAll('[data-action]')].map((el) => `${el.getAttribute('data-action')}@${el.getAttribute('data-action-target') ?? ''}`);
		assert.equal(keys.length, 1 + c.secondary, `${c.name}: primary + every secondary rendered once`);
		assert.equal(new Set(keys).size, keys.length);
		assert.equal(bar.querySelectorAll('[aria-haspopup="menu"]').length, c.secondary ? 1 : 0, `${c.name}: More only with secondaries`);
	}
});

test('a duplicate (id, target) in one bar throws when rendered in dev; the same id on two targets does not', () => {
	assert.throws(() => dev.render(dev.Duplicate, { props: { same: true } }).body, /Track actions: duplicate action \(id@target\) play@track-1/);
	assert.doesNotThrow(() => dev.render(dev.Duplicate, { props: { same: false } }).body);
});

test('assumeWidth picks the inline set statically: compact keeps fewer actions inline than wide', () => {
	const visible = (/** @type {number} */ vw) => {
		const d = doc({ name: 'short-8', assumeWidth: headerWidth(vw) });
		return [...d.querySelectorAll('[data-ab-slot]')].filter((el) => !el.classList.contains('ab-off')).length;
	};
	const header = (/** @type {number} */ vw) => doc({ name: 'short-8', assumeWidth: headerWidth(vw) }).querySelector('[data-tsu="DetailHeader"]');
	assert.ok(visible(320) < visible(1440), `${visible(320)} < ${visible(1440)}`);
	assert.ok(header(390)?.classList.contains('compact'));
	assert.ok(header(1440)?.classList.contains('wide'));
	assert.ok(doc({ name: 'short-8' }).querySelector('[data-tsu="DetailHeader"]')?.classList.contains('auto'));
});

test('a Container or PageShell inside a PageShell renders flush; outside it keeps its gutter', () => {
	const d = new JSDOM(render(Nested, {}).body).window.document;
	const outer = /** @type {HTMLElement} */ (d.querySelector('[data-probe="outer"]'));
	const inner = /** @type {HTMLElement} */ (d.querySelector('[data-probe="inner"]'));
	assert.ok(!outer.classList.contains('flush'));
	assert.match(outer.getAttribute('style') ?? '', /padding-inline: max\(2rem/);
	assert.ok(inner.classList.contains('flush'));
	assert.doesNotMatch(inner.getAttribute('style') ?? '', /padding-inline|max-width/);
	assert.ok(d.querySelector('[data-probe="shell"]')?.classList.contains('nested'));
});

async function cssdiff() {
	for (const bin of [process.env.CSSDIFF, 'cssdiff'].filter(Boolean)) {
		try {
			await run(/** @type {string} */ (bin), ['--version']);
			return /** @type {string} */ (bin);
		} catch {}
	}
	return null;
}
const bin = await cssdiff();

async function fontDirs() {
	const dirs = [join(ROOT, 'src/lib/styles/fonts')];
	for (const cjk of ['/usr/share/fonts/opentype/noto', '/usr/share/fonts/noto-cjk']) {
		try {
			await access(cjk);
			dirs.push(cjk);
			break;
		} catch {}
	}
	return dirs.flatMap((d) => ['--font-dir', d]);
}

/** @param {string} dir @param {string[]} viewports */
async function layout(dir, viewports) {
	const args = ['layout', dir, '--viewport', viewports.join(','), ...(await fontDirs())];
	try {
		await run(/** @type {string} */ (bin), args, { maxBuffer: 16 << 20 });
		return '';
	} catch (/** @type {any} */ error) {
		return String(error.stdout || error.stderr || error.message)
			.split('\n')
			.filter((l) => !l.startsWith('ICU4X'))
			.join('\n');
	}
}

test('cssdiff layout finds no error in the static render, per width and in the container-query fallback', { skip: bin ? false : 'cssdiff not found (set CSSDIFF)' }, async () => {
	const dir = await mkdtemp(join(tmpdir(), 'tsu-composition-'));
	try {
		const failures = [];
		for (const vw of WIDTHS) {
			const at = join(dir, String(vw));
			await mkdir(at);
			for (const c of CASES) {
				const out = render(Page, { props: { name: c.name, assumeWidth: headerWidth(vw) } });
				await writeFile(join(at, `${c.name}.html`), page(c.name, out.head, out.body, css));
			}
			const report = await layout(at, [`${vw}x900`]);
			if (report) failures.push(`at ${vw}px:\n${report}`);
		}
		const auto = join(dir, 'auto');
		await mkdir(auto);
		for (const c of CASES) {
			const out = render(Page, { props: { name: c.name } });
			await writeFile(join(auto, `${c.name}.html`), page(c.name, out.head, out.body, css));
		}
		const report = await layout(auto, WIDTHS.map((/** @type {number} */ w) => `${w}x900`));
		if (report) failures.push(`fallback:\n${report}`);
		assert.deepEqual(failures, []);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
