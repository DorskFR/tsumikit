import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import { compile } from 'svelte/compiler';
import { JSDOM } from 'jsdom';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LINK = join(ROOT, 'src/lib/components/atoms/Link.svelte');
const NAVBAR = join(ROOT, 'src/lib/components/layouts/NavBar.svelte');
const read = (/** @type {string} */ p) => readFile(join(ROOT, p), 'utf8');
const linkSrc = await readFile(LINK, 'utf8');
const navSrc = await readFile(NAVBAR, 'utf8');
const linkCss = compile(linkSrc, { filename: LINK, css: 'external' }).css?.code ?? '';
const navCss = compile(navSrc, { filename: NAVBAR, css: 'external' }).css?.code ?? '';
const flat = (/** @type {string} */ s) => s.replace(/\.svelte-[\w-]+/g, '').replace(/:where\(\)/g, '').replace(/\s+/g, ' ');

const STUDY = ['Today', 'Practice', 'Lecture', 'Grammar', 'Tasks', 'Progress', 'Me'].map((label, i) => ({ href: `/${i}`, label, icon: 'home', current: i === 0 }));

/** @param {'server' | 'client'} generate @param {string} entry */
async function bundle(generate, entry) {
	const out = await esbuild.build({
		stdin: { contents: entry, resolveDir: ROOT, loader: 'js' },
		bundle: true,
		write: false,
		format: 'iife',
		platform: generate === 'server' ? 'node' : 'browser',
		conditions: generate === 'server' ? ['svelte', 'node', 'import'] : ['svelte', 'browser', 'import'],
		define: { 'import.meta.env.DEV': 'false' },
		plugins: [sveltePlugin({ compilerOptions: { css: 'injected', generate } })]
	});
	return out.outputFiles[0].text;
}

const entry = `import { createRawSnippet } from 'svelte';
import Link from ${JSON.stringify(LINK)};
import NavBar from ${JSON.stringify(NAVBAR)};
const text = (t) => createRawSnippet(() => ({ render: () => '<span>' + t + '</span>' }));`;

const ctx = vm.createContext({ console, URL, TextEncoder, TextDecoder, setTimeout, clearTimeout, queueMicrotask, Promise });
ctx.globalThis = ctx;
vm.runInContext(await bundle('server', `${entry}\nimport { render } from 'svelte/server';\nglobalThis.__t = { render, Link, NavBar, text };`), ctx);
const { render, Link, NavBar, text } = ctx.__t;
const html = (/** @type {any} */ C, /** @type {Record<string, unknown>} */ props) => {
	const { window } = new JSDOM(`<!doctype html><body>${render(C, { props }).body}</body>`);
	return window.document;
};
const client = await bundle('client', `${entry}\nimport { mount, flushSync } from 'svelte';\nglobalThis.__t = { mount, flushSync, Link, NavBar, text };`);

test('Link wraps its text in an inline run that paints the fx, for both the anchor and the button', () => {
	for (const props of [{ href: '/a' }, {}]) {
		const doc = html(Link, { ...props, children: text('Exam tasks') });
		const link = /** @type {HTMLElement} */ (doc.querySelector('[data-tsu="Link"]'));
		assert.equal(link.tagName, props.href ? 'A' : 'BUTTON');
		const outer = /** @type {HTMLElement} */ (link.firstElementChild);
		assert.ok(outer.classList.contains('link-text'), link.outerHTML);
		assert.equal(link.children.length, 1);
		const ink = /** @type {HTMLElement} */ (outer.firstElementChild);
		assert.ok(ink.classList.contains('link-ink'));
		assert.equal(ink.textContent, 'Exam tasks');
		assert.equal(link.textContent, 'Exam tasks');
	}
});

test('sweep and highlight paint on .link-ink, never on the link box', () => {
	const css = flat(linkCss);
	const scope = (/** @type {string} */ v) => `[data-fx-link='${v}'] [data-fx-link]:not([data-fx-link='${v}'])`;
	assert.ok(css.includes(scope('sweep')) && css.includes(scope('highlight')), 'closest-ancestor selectors kept');
	assert.ok(css.includes(":not([data-fx-link]:not([data-fx-link='sweep'])"), 'sweep stays the default');
	const blocks = [...css.matchAll(/(?:^|[{};] )\.link-ink \{([^{}]*)\}/g)].map((m) => m[1]).filter((b) => b.includes('background'));
	assert.equal(blocks.length, 2, 'one ink block per variant');
	const [sweep, highlight] = blocks;
	const raised = [...css.matchAll(/&(\.underline-always)?(:hover|:is\(:focus-visible, :active\)) \.link-ink \{([^{}]*)\}/g)];
	assert.equal(raised.length, 6, 'hover and focus/press raise the ink per variant');
	assert.match(sweep, /background-image: linear-gradient\(currentColor, currentColor\)/);
	assert.match(sweep, /background-position: 100% 100%, 0 100%;/);
	assert.match(sweep, /background-size: 0% 1\.5px, 0% 1px;/);
	assert.match(css, /&\.underline-always \.link-ink \{ background-size: 0% 1\.5px, 100% 1px; \}/);
	assert.match(css, /&:hover \.link-ink \{ background-position: 0% 100%, 0 100%; background-size: 100% 1\.5px, 0% 1px; \}/);
	assert.match(css, /&\.underline-always:hover \.link-ink \{ background-size: 100% 1\.5px, 100% 1px; \}/);
	assert.match(sweep, /transition: background-size var\(--dur-fast\) var\(--ease-out\);/);
	assert.match(highlight, /background-size: 0% 100%;/);
	assert.match(css, /\.link-text, \.link-ink \{ margin-inline: calc\(-1 \* var\(--sp-0-5\)\); padding-inline: var\(--sp-0-5\); \}/, 'each level holds the marker overhang in its own padding');
	assert.match(highlight, /transition: background-size var\(--dur-instant\) var\(--ease-out\) var\(--dur-exit\), --link-mark var\(--dur-exit\) ease;/);
	assert.match(
		css,
		/&:hover \.link-ink \{ color: color-mix\(in oklab, currentColor 70%, var\(--text\)\); --link-mark: color-mix\(in srgb, currentColor 20%, transparent\); background-size: 100% 100%; transition: background-size var\(--dur-fast\) var\(--ease-out\) var\(--dur-instant\), --link-mark var\(--dur-press\) ease; \}/
	);
	const outside = css.replace(/\.link-ink \{[^{}]*\}/g, '');
	assert.doesNotMatch(outside, /background-(image|size|position)/, 'the link box paints nothing');
	assert.match(css, /\.link-block \{ display: flex; align-items: center;/, 'a block link is the flex box');
	assert.doesNotMatch(css.replace(/\.link-block \{[^{}]*\}/, ''), /display:/, 'the outer run keeps its default display so a flex link blockifies it, not the ink');
	assert.match(css, /@property --link-mark \{ syntax: '<color>'; inherits: false;/, 'the marker colour is set on the ink itself');
	assert.deepEqual([...new Set(css.match(/--link-[a-z]+/g))], ['--link-mark'], 'the animated marker colour is the only variable');
	assert.doesNotMatch(css, /prefers-reduced-motion/, 'reduced motion stays with the global reset');
	assert.doesNotMatch(css, /transition(-property)?:[^;]*\b(width|height|top|left|margin|padding|inset)\b/);
});

test('NavBar defaults to labels="fit" and sizes every label from the widest word', () => {
	const doc = html(NavBar, { items: STUDY, label: 'Main', placement: 'bar' });
	const nav = /** @type {HTMLElement} */ (doc.querySelector('nav'));
	assert.ok(nav.classList.contains('labels-fit'));
	assert.ok(nav.classList.contains('stacked'));
	assert.ok(!nav.hasAttribute('style'), 'the bar carries no variable');
	const fit = (/** @type {string} */ em) =>
		`font-size: calc(var(--fs-micro) + round(down, clamp(0px, 100cqi / ${em} - var(--fs-micro), var(--fs-xs) - var(--fs-micro)), var(--fs-xs) - var(--fs-micro)));`;
	const labels = [...doc.querySelectorAll('.navbar-label')];
	assert.deepEqual(labels.map((l) => l.textContent), STUDY.map((i) => i.label));
	assert.ok(labels.every((l) => l.getAttribute('style') === fit('4.60')), 'Grammar = G r a m m a r, one size for the whole bar');
	const multi = html(NavBar, { items: [{ value: 'a', label: 'Saturday farmers market' }, { value: 'b', label: 'Go' }], label: 'M', maxWidth: '20rem', style: 'color: red' });
	assert.equal(multi.querySelector('nav')?.getAttribute('style'), 'color: red');
	assert.equal(multi.querySelector('.navbar-row')?.getAttribute('style'), 'max-width: 20rem;');
	assert.equal(multi.querySelector('.navbar-label')?.getAttribute('style'), fit('4.52'), 'longest word, not the whole label');
	const cjk = html(NavBar, { items: [{ value: 'a', label: '設定画面' }], label: 'M' });
	assert.equal(cjk.querySelector('.navbar-label')?.getAttribute('style'), fit('4.00'));
	for (const labels of ['truncate', 'full']) {
		const d = html(NavBar, { items: STUDY, label: 'Main', labels });
		assert.ok(d.querySelector('nav')?.classList.contains(`labels-${labels}`), labels);
		assert.ok(!d.querySelector('nav')?.classList.contains('labels-fit'));
		assert.ok([...d.querySelectorAll('.navbar-label')].every((l) => !l.hasAttribute('style')), 'only fit sizes the label');
	}
});

test('NavBar label mode survives a client mount', () => {
	const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
	window.eval(client);
	const { mount, flushSync, NavBar: Nav } = /** @type {any} */ (window).__t;
	mount(Nav, { target: window.document.body, props: { items: STUDY, label: 'Main', labels: 'full' } });
	flushSync();
	const nav = /** @type {HTMLElement} */ (window.document.querySelector('nav'));
	assert.ok(nav.classList.contains('labels-full'));
	assert.ok(!nav.hasAttribute('style'));
	assert.ok([...nav.querySelectorAll('.navbar-label')].every((l) => !l.getAttribute('style')), 'full leaves the label at its own size');
});

test('fit steps the stacked label down the type scale by container width, then wraps two lines, then ellipsis', () => {
	const css = flat(navCss);
	assert.match(navSrc, /labels\?: 'fit' \| 'truncate' \| 'full';/);
	assert.match(navSrc, /labels = 'fit',/);
	assert.match(navSrc, /'fit' drops the font one type-scale\s+\* step, to 10px/, 'the floor is documented on the prop');
	assert.match(css, /\.stacked\.labels-fit :is\(\.navbar-inner, \.navbar-side\) \{ gap: 0; \}/, 'items give their gap to the label');
	const link = css.match(/\.stacked\.labels-fit \.navbar-link \{([^}]*)\}/)?.[1] ?? '';
	assert.match(link, /container-type: inline-size;/);
	assert.match(link, /contain-intrinsic-inline-size: 4rem;/, 'shrink-to-fit navs keep a sane width');
	assert.match(link, /padding-inline: 0;/);
	const label = css.match(/\.stacked\.labels-fit \.navbar-label \{([^}]*)\}/)?.[1] ?? '';
	assert.ok(navSrc.includes("orientation === 'stacked' && labels === 'fit'\n\t\t\t? `calc(var(--fs-micro) + round(down, clamp(0px, 100cqi / ${labelEm} - var(--fs-micro)"), 'the step is set inline on each label');
	assert.match(navSrc, /<span class="navbar-label" style:font-size=\{fitFontSize\}>/);
	assert.doesNotMatch(label, /font-size/);
	assert.match(label, /-webkit-line-clamp: 2;/);
	assert.match(label, /white-space: normal;/);
	assert.match(label, /text-align: center;/);
	assert.match(css, /\.navbar-label \{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/, 'truncate keeps the one-line ellipsis');
	assert.match(css, /\.labels-full \.navbar-label \{ max-width: none; overflow: visible; \}/);
	assert.ok(css.indexOf('.labels-full .navbar-label') > css.indexOf('.stacked .navbar-label {'), 'full wins over the stacked cap');
});

test('demos show tap-sized links and a seven-item phone bar in every label mode', async () => {
	const taps = await read('src/demo/atoms/Link/05-TapTargets.svelte');
	assert.match(taps, /\['sweep', 'highlight'\]/);
	assert.match(taps, /<Link block href="#link">Exam tasks<\/Link>/, 'standalone links use the public block mode for their tap size');
	assert.match(taps, /<Text>[\s\S]*<Link href="#link" underline="always">wraps across lines/);
	const many = await read('src/demo/layouts/NavBar/04-ManyItems.svelte');
	for (const l of ['Today', 'Practice', 'Lecture', 'Grammar', 'Tasks', 'Progress', 'Me']) assert.match(many, new RegExp(`label: '${l}'`));
	assert.match(many, /\['fit', 'truncate'\]/);
	assert.match(many, /max-width: 24\.375rem;/, '390px');
	assert.doesNotMatch(many + taps, /\.navbar-label|\.link-ink/, 'demos use the public API only');
});
