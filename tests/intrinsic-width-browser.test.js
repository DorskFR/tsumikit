import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildFixture } from './fixtures/build.mjs';

/** Query containers that still size to their content; every state named here is a case of IntrinsicWidthFixture. */
const SIZED = { NavBar: ['NavBar', 'NavBar stacked'], Pagination: ['Pagination'], ActionBar: ['ActionBar'], AttachmentList: ['AttachmentList'] };
/** Query containers that take the width they are given (docs/layout.md), and why. */
const FILLS = {
	AppShell: 'its regions are tracks of the page grid',
	Artwork: 'without `size` it is documented to fill its container',
	Cluster: '`stackAt` is documented to stop shrink-wrapping',
	DataTable: 'documented to need a width from its parent',
	DetailHeader: 'a page-wide header',
	MasterDetail: 'documented to need a width from its parent',
	ResizablePanel: 'a page layout',
	Toolbar: 'a full-width row; its width decides what collapses'
};

const PLAYWRIGHT = 'playwright';
/** @type {any} */
let browser;
/** @type {any} */
let page;
try {
	browser = await (await import(PLAYWRIGHT)).chromium.launch();
} catch {}
const skip = browser ? false : 'playwright chromium cannot launch';

before(async () => {
	if (!browser) return;
	const css = ['tokens', 'themes', 'reset', 'utilities'].map((f) => readFileSync(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')).join('\n');
	const bundle = await buildFixture('mount-intrinsic-width.js');
	page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
	await page.setContent(`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${css}</style></head><body style="margin: 0"></body></html>`);
	await page.addScriptTag({ content: bundle });
});
after(() => browser?.close());

/** Mounts a fixture case in a parent with `style`; `sibling` puts a fixed box beside it. @param {string} name @param {string} style @param {boolean} [sibling] */
const measure = (name, style, sibling = false) =>
	page.evaluate(async (/** @type {{ name: string, style: string, sibling: boolean }} */ { name, style, sibling }) => {
		const { mount, unmount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
		const host = document.createElement('div');
		host.style.cssText = style;
		const box = sibling ? host.appendChild(document.createElement('div')) : host;
		if (sibling) {
			box.style.minWidth = '0';
			host.insertAdjacentHTML('beforeend', '<div style="flex: none; width: 6rem">end</div>');
		}
		document.body.append(host);
		const app = mount(Fixture, { target: box, props: { name } });
		flushSync();
		await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));
		const root = /** @type {HTMLElement} */ (box.querySelector('[data-tsu]'));
		const rect = root.getBoundingClientRect();
		const parts = Array.from(root.querySelectorAll('a, button, li, .navbar-label'), (e) => ({ link: e.matches('.navbar-link'), label: e.matches('.navbar-label'), r: e.getBoundingClientRect().toJSON() })).filter((p) => p.r.width);
		const out = { width: rect.width, left: rect.left, right: rect.right, parts, hostRight: host.getBoundingClientRect().right };
		await unmount(app);
		host.remove();
		return out;
	}, { name, style, sibling });

test('every query container either sizes to its content or is listed as filling its parent', () => {
	const root = fileURLToPath(new URL('../src/lib/components', import.meta.url));
	const containers = readdirSync(root, { recursive: true, encoding: 'utf8' })
		.filter((f) => f.endsWith('.svelte') && /container-type:\s*inline-size|container:\s*[\w-]+\s*\/\s*inline-size/.test(readFileSync(`${root}/${f}`, 'utf8').replace(/@supports[^{]*/g, '')))
		.map((f) => basename(f, '.svelte'));
	assert.deepEqual(containers.sort(), [...Object.keys(SIZED), ...Object.keys(FILLS)].sort(), 'a query container has no width of its own: add it to SIZED with a fixture case, or to FILLS with the reason');
});

test('content-sized query containers keep their width in a flex row, a fit-content box and a start-aligned column', { skip }, async () => {
	for (const name of Object.values(SIZED).flat()) {
		for (const style of ['display: flex; width: 900px', 'width: fit-content', 'display: flex; flex-direction: column; align-items: flex-start; width: 900px', 'display: flex; justify-content: flex-end; width: 900px']) {
			const got = await measure(name, style);
			assert.ok(got.width > 60, `${name} in "${style}" is ${got.width}px wide`);
			for (const { r } of got.parts) assert.ok(r.left >= got.left - 1 && r.right <= got.right + 1, `${name} in "${style}": a part leaves the box`);
		}
	}
});

test('inline NavBar items in a header size to their content, never overlap and drop their labels together', { skip }, async () => {
	for (const width of [1440, 1024, 800, 390]) {
		const got = await measure('NavBar', `display: flex; width: ${width}px`, true);
		const links = got.parts.filter((/** @type {any} */ p) => p.link).map((/** @type {any} */ p) => p.r);
		const labels = got.parts.filter((/** @type {any} */ p) => p.label).map((/** @type {any} */ p) => p.r);
		assert.equal(links.length, 5);
		for (let i = 1; i < 5; i++) assert.ok(links[i].left >= links[i - 1].right, `${width}px: link ${i} overlaps the one before`);
		assert.ok(links[4].right <= got.right + 0.5 && got.right <= got.hostRight, `${width}px: links stay inside the bar`);
		const beside = labels.map((/** @type {any} */ l, /** @type {number} */ i) => l.left - links[i].left > 20 && Math.abs(l.top + l.height / 2 - links[i].top - links[i].height / 2) < 2);
		assert.deepEqual(beside, Array(5).fill(width >= 800), `${width}px: labels beside their icon`);
		if (width >= 800) assert.ok(new Set(links.map((/** @type {any} */ l) => Math.round(l.width))).size > 1, 'widths follow the labels');
	}
});
