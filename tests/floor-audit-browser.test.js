import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { auditFloor, RULES } from '../lint/floor/audit.mjs';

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

const PHONE = { width: 390, height: 844 };
const BASE = `<style>
body { margin: 0; font: 16px/1.4 sans-serif; }
button { font: inherit; height: 44px; padding: 0 16px; background: none; border: 0; }
.boxed { background: #ddd; border: 1px solid #999; }
svg { width: 20px; height: 20px; }
</style>`;
const ICON = '<svg viewBox="0 0 1 1"></svg>';
const PNG_2PX =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP8z8Dwn4GBgQEADQQB/1nLmxkAAAAASUVORK5CYII=';

/**
 * @param {string} body
 * @param {{ viewport?: { width: number, height: number }, options?: Parameters<typeof auditFloor>[0], scrollEnd?: boolean }} [opts]
 * @returns {Promise<{ rule: string, key: string, message: string }[]>}
 */
async function audit(body, opts = {}) {
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: opts.viewport ?? PHONE });
		await page.setContent(
			body.startsWith('<!doctype') ? body : `<!doctype html><html><head>${BASE}</head><body>${body}</body></html>`
		);
		await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => {}))));
		if (opts.scrollEnd)
			await page.evaluate(() => {
				const el = /** @type {Element} */ (document.scrollingElement);
				el.scrollTop = el.scrollHeight;
			});
		return await page.evaluate(auditFloor, opts.options ?? {});
	} finally {
		await instance.close();
	}
}

/**
 * @param {{ rule: string }[]} findings
 * @param {string} rule
 */
const count = (findings, rule) => findings.filter((f) => f.rule === rule).length;

/** @param {string} name */
const fixture = (name) => readFile(new URL(`./fixtures/floor/${name}`, import.meta.url), 'utf8');

test('every finding rule is documented with a hint', () => {
	assert.ok(RULES.every((r) => r.id && r.description && r.hint));
	assert.equal(new Set(RULES.map((r) => r.id)).size, RULES.length);
});

test('album screen with stacked button rows, mixed icon styles and a repeated title is reported; the tidy one is clean', { skip }, async () => {
	const bad = await audit(await fixture('album-bad.html'));
	assert.deepEqual(bad.map((f) => f.rule).sort(), ['action-rows', 'control-mix', 'duplicate-title']);
	assert.match(bad[0].message, /4 stacked rows of buttons \(max 2\): Play album, Shuffle \| Unmonitored, More \| Queue, Share \| Download/);
	assert.deepEqual(await audit(await fixture('album-good.html')), []);
});

test('action-rows ignores rows that carry text, rows separated by content, navigation and per-item rows', { skip }, async () => {
	const labelled = Array.from({ length: 5 }, (_, i) => `<div style="display:flex"><span>Setting ${i}</span><button class="boxed">Edit</button></div>`).join('');
	assert.equal(count(await audit(labelled), 'action-rows'), 0);
	const separated = Array.from({ length: 4 }, (_, i) => `<p>Section ${i}</p><div><button class="boxed">Act ${i}</button></div>`).join('');
	assert.equal(count(await audit(separated), 'action-rows'), 0);
	const nav = `<nav>${Array.from({ length: 4 }, (_, i) => `<div><button>Tab ${i}</button></div>`).join('')}</nav>`;
	assert.equal(count(await audit(nav), 'action-rows'), 0);
	const items = `<ul style="list-style:none;margin:0;padding:0">${Array.from({ length: 4 }, (_, i) => `<li><button class="boxed">Reply ${i}</button><button class="boxed">Hide ${i}</button></li>`).join('')}</ul>`;
	assert.equal(count(await audit(items), 'action-rows'), 0);
	const rows = `<div role="table">${Array.from({ length: 4 }, (_, i) => `<div role="row"><button class="boxed">Open ${i}</button></div>`).join('')}</div>`;
	assert.equal(count(await audit(rows), 'action-rows'), 0);
	const stacked = Array.from({ length: 3 }, (_, i) => `<div><button class="boxed">Act ${i}</button></div>`).join('');
	assert.equal(count(await audit(stacked), 'action-rows'), 1);
	assert.equal(count(await audit(stacked, { options: { maxActionRows: 3 } }), 'action-rows'), 0);
});

test('row-height reports boxed siblings of different heights only', { skip }, async () => {
	const bad = await audit('<div style="display:flex;align-items:center"><button class="boxed">Save</button><button class="boxed" style="height:56px">Cancel</button></div>');
	assert.equal(count(bad, 'row-height'), 1);
	assert.match(bad[0].message, /button "Save" is 44px tall next to button "Cancel" at 56px/);
	const good = await audit('<div style="display:flex;align-items:center"><button class="boxed">Save</button><button style="height:56px">Cancel</button></div>');
	assert.equal(count(good, 'row-height'), 0);
	const withSwitch = await audit('<div style="display:flex;align-items:center"><button class="boxed" role="switch" aria-checked="true" aria-label="Auto" style="height:24px"></button><button class="boxed">Run now</button></div>');
	assert.equal(count(withSwitch, 'row-height'), 0);
});

test('control-mix needs both styles among icon-only buttons of one group', { skip }, async () => {
	const row = (/** @type {string} */ a, /** @type {string} */ b) =>
		`<p>Title</p><div style="display:flex"><button class="${a}" aria-label="One">${ICON}</button><button class="${b}" aria-label="Two">${ICON}</button><button class="boxed" aria-label="Three">${ICON}</button></div>`;
	assert.equal(count(await audit(row('', 'boxed')), 'control-mix'), 1);
	assert.equal(count(await audit(row('boxed', 'boxed')), 'control-mix'), 0);
	const emphasis = `<p>Title</p><div style="display:flex"><button aria-label="Prev">${ICON}</button><button class="boxed" aria-label="Pause">${ICON}</button><button aria-label="Next">${ICON}</button></div>`;
	assert.equal(count(await audit(emphasis), 'control-mix'), 0);
	const withText = '<div style="display:flex"><button>Unmonitored</button><button class="boxed" aria-label="More">' + ICON + '</button></div>';
	assert.equal(count(await audit(withText), 'control-mix'), 0);
});

test('duplicate-title skips list rows and small text', { skip }, async () => {
	assert.equal(count(await audit('<header style="font-size:20px">Inbox</header><h1>Inbox</h1>'), 'duplicate-title'), 1);
	assert.equal(count(await audit('<ul><li><h2>Intro</h2></li><li><h2>Intro</h2></li></ul>'), 'duplicate-title'), 0);
	assert.equal(count(await audit('<p>Inbox</p><p>Inbox</p>'), 'duplicate-title'), 0);
});

test('overflow-x names the element that widens the page', { skip }, async () => {
	const bad = await audit('<div id="wide" style="width:600px;height:20px">wide</div>');
	assert.equal(count(bad, 'overflow-x'), 1);
	assert.match(bad[0].message, /div#wide "wide" pushes the page 210px wider than the 390px viewport/);
	const scroller = await audit('<div style="overflow-x:auto"><div style="width:600px;height:20px">wide</div></div>');
	assert.equal(count(scroller, 'overflow-x'), 0);
});

test('clipped-text allows an ellipsis and a line clamp', { skip }, async () => {
	const long = 'A very long label that cannot fit in one hundred pixels';
	const cut = (/** @type {string} */ extra) => `<div style="width:100px;white-space:nowrap;overflow:hidden;${extra}">${long}</div>`;
	assert.equal(count(await audit(cut('')), 'clipped-text'), 1);
	assert.equal(count(await audit(cut('text-overflow:ellipsis')), 'clipped-text'), 0);
	assert.equal(count(await audit(`<div style="width:100px;height:20px;overflow:hidden">${long}</div>`), 'clipped-text'), 1);
	assert.equal(
		count(await audit(`<div style="width:100px;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2">${long}</div>`), 'clipped-text'),
		0
	);
});

test('broken-image and stretched-image', { skip }, async () => {
	const broken = await audit('<img alt="cover" src="data:image/png;base64,AAAA" style="width:80px;height:80px">');
	assert.equal(count(broken, 'broken-image'), 1);
	const stretched = await audit(`<img alt="cover" src="${PNG_2PX}" style="width:200px;height:200px">`);
	assert.equal(count(stretched, 'stretched-image'), 1);
	assert.match(stretched[0].message, /2px-wide image drawn at 200px/);
	const small = await audit(`<img alt="dot" src="${PNG_2PX}" style="width:2px;height:2px">`);
	assert.deepEqual(small, []);
});

test('stuck-busy reports a visible spinner, not a hidden one', { skip }, async () => {
	assert.equal(count(await audit('<div aria-busy="true" style="width:20px;height:20px"></div>'), 'stuck-busy'), 1);
	const nested = await audit('<div class="loading" aria-busy="true"><div class="spinner" style="width:20px;height:20px"></div></div>');
	assert.equal(count(nested, 'stuck-busy'), 1);
	assert.match(nested[0].message, /div\.spinner is still shown/);
	assert.equal(count(await audit('<div aria-busy="true" hidden style="width:20px;height:20px"></div>'), 'stuck-busy'), 0);
	assert.equal(count(await audit('<div role="progressbar" aria-valuenow="40" style="width:20px;height:20px"></div>'), 'stuck-busy'), 0);
});

test('overlap reports a control under another element; covered reports content under a fixed bar at the end of the page', { skip }, async () => {
	const overlapped = await audit('<div style="position:relative"><button class="boxed">Save</button><div id="badge" style="position:absolute;inset:0;width:120px;height:44px;background:#f00">New</div></div>');
	assert.equal(count(overlapped, 'overlap'), 1);
	assert.match(overlapped[0].message, /button "Save" is covered by div#badge "New"/);

	const bar = '<div id="bar" style="position:fixed;left:0;right:0;bottom:0;height:80px;background:#000">bar</div>';
	const page = (/** @type {string} */ pad) => `<div style="height:1200px"></div><p id="last" style="margin:0;${pad}">Last line</p>${bar}`;
	const hidden = await audit(page(''), { scrollEnd: true, options: { pass: 'end' } });
	assert.equal(count(hidden, 'covered'), 1);
	assert.match(hidden[0].message, /p#last "Last line" stays under div#bar "bar"/);
	assert.equal(count(await audit(page('padding-bottom:80px'), { scrollEnd: true, options: { pass: 'end' } }), 'covered'), 0);
	assert.equal(count(await audit(page('')), 'overlap'), 0);
});

test('small-target applies on phones only and unnamed-control everywhere', { skip }, async () => {
	const btn = (/** @type {number} */ px, /** @type {string} */ label) =>
		`<button aria-label="${label}" style="height:${px}px;width:${px}px;padding:0">${ICON}</button>`;
	const tiny = `<p>Title</p>${btn(12, 'Close')}`;
	assert.equal(count(await audit(tiny), 'small-target'), 1);
	assert.equal(count(await audit(tiny, { viewport: { width: 1440, height: 900 } }), 'small-target'), 0);
	assert.equal(count(await audit(`<p>Title</p>${btn(20, 'Close')}`), 'small-target'), 0);
	assert.equal(count(await audit(`<p>Title</p><div style="display:flex">${btn(20, 'Close')}${btn(20, 'Pin')}</div>`), 'small-target'), 2);
	assert.equal(count(await audit('<p>Read the <a href="/x">docs</a> first.</p>'), 'small-target'), 0);
	assert.equal(count(await audit(`<p>Title</p><button>${ICON}</button>`), 'unnamed-control'), 1);
	assert.equal(count(await audit(`<p>Title</p><button aria-label="Close">${ICON}</button>`), 'unnamed-control'), 0);
});

test('an open modal is audited alone', { skip }, async () => {
	const page = '<header style="font-size:20px">Inbox</header><h1>Inbox</h1>';
	const sheet = `${page}<dialog id="sheet"><h2>Now playing</h2><button aria-label="Close">${ICON}</button><button>${ICON}</button></dialog><script>document.getElementById('sheet').showModal()</script>`;
	const findings = await audit(sheet);
	assert.deepEqual(findings.map((f) => f.rule), ['unnamed-control']);
});

test('covered reports content that starts under a top bar, not content scrolled under it', { skip }, async () => {
	const bar = '<div id="top" style="position:fixed;left:0;right:0;top:0;height:60px;background:#000">bar</div>';
	const under = await audit(`${bar}<p id="first" style="margin:0">First line</p><div style="height:1200px"></div>`);
	assert.equal(count(under, 'covered'), 1);
	assert.match(under[0].message, /p#first "First line" starts under div#top "bar" at the top of the page/);
	assert.equal(count(await audit(`${bar}<p style="margin:0;padding-top:60px">First line</p><div style="height:1200px"></div>`), 'covered'), 0);
	const announcer = '<div aria-live="assertive" style="position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Inbox</div>';
	assert.deepEqual(await audit(`${bar}${announcer}<p style="margin:0;padding-top:60px">First line</p>`), []);
	const scrolled = await audit(`${bar}<div style="height:60px"></div><div style="height:1200px"></div><p style="margin:0">Mid</p><div style="height:820px"></div>`, { scrollEnd: true, options: { pass: 'end' } });
	assert.equal(count(scrolled, 'covered'), 0);
});

test('ignore selectors drop findings under them', { skip }, async () => {
	const body = '<div class="legacy"><header style="font-size:20px">Inbox</header><h1>Inbox</h1></div>';
	assert.equal(count(await audit(body, { options: { ignore: ['.legacy'] } }), 'duplicate-title'), 0);
});
