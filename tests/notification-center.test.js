import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { JSDOM } from 'jsdom';
import { dayLabel } from '../src/lib/components/organisms/notification-center.ts';
import { buildFixture } from './fixtures/build.mjs';
import { installPopover } from './helpers/popover.js';

const bundle = await buildFixture('mount-notification.svelte.js');
const settle = () => new Promise((r) => setTimeout(r, 0));
/** @type {import('jsdom').DOMWindow[]} */
const windows = [];
after(() => {
	for (const w of windows) w.close();
});

/** @param {Record<string, unknown>} init */
function render(init) {
	const w = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	}).window;
	windows.push(w);
	w.matchMedia = /** @type {any} */ (
		() => ({ matches: false, addEventListener() {}, removeEventListener() {} })
	);
	installPopover(w);
	w.HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	w.HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
		this.dispatchEvent(new w.Event('close'));
	};
	w.eval(bundle);
	const { mount, flushSync, Fixture, props } = w.__fixture;
	const live = props(init);
	mount(Fixture, { target: w.document.body, props: { live } });
	flushSync();
	const doc = w.document;
	const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (doc.querySelector(s));
	const qa = (/** @type {string} */ s) => /** @type {HTMLElement[]} */ ([...doc.querySelectorAll(s)]);
	const click = async (/** @type {HTMLElement} */ el) => {
		el.click();
		flushSync();
		await settle();
	};
	const key = async (/** @type {Element} */ el, /** @type {string} */ k) => {
		el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
		flushSync();
		await settle();
	};
	const set = async (/** @type {Record<string, unknown>} */ patch) => {
		Object.assign(live, patch);
		flushSync();
		await settle();
		flushSync();
	};
	const logged = () => JSON.parse(JSON.stringify(live.log));
	return { w, doc, live, q, qa, click, key, set, flushSync, logged };
}

const now = Date.now();
const approval = {
	id: 'a1',
	title: 'Deploy api to production',
	text: 'Requested by the release pipeline',
	time: now,
	unread: true,
	tone: 'warning',
	actions: [
		{ id: 'approve', label: 'Approve', variant: 'primary' },
		{ id: 'reject', label: 'Reject', variant: 'danger', requiresConfirm: true }
	]
};
const info = { id: 'i1', title: 'Backup finished', time: now - 86_400_000, tone: 'info' };
const resolved = { id: 'r1', title: 'Token rotation', time: now, state: 'Approved on phone', actions: approval.actions };

test('bell: badge hidden at 0, capped at 99+, exact count in the accessible name', async () => {
	for (const sheet of [false, true]) {
		const t = render({ sheet, unread: 0 });
		const bell = t.q('[data-tsu="NotificationCenter"] [aria-haspopup="dialog"]');
		assert.equal(bell.getAttribute('aria-expanded'), 'false');
		assert.equal(t.q('.pop-count, .btn-count'), null, `no badge at 0 (sheet=${sheet})`);
		await t.set({ unread: 150 });
		assert.equal(t.q('.pop-count, .btn-count').textContent, '99+');
		const name = (bell.getAttribute('aria-label') ?? '') + (t.q('.btn-count-sr')?.textContent ?? '');
		assert.match(name, /Notifications, 150/);
	}
});

test('bell: dot shows only at 0, names itself, and neither wiggles nor chimes', async () => {
	for (const sheet of [false, true]) {
		const t = render({ sheet, unread: 0 });
		const bell = t.q('[data-tsu="NotificationCenter"] [aria-haspopup="dialog"]');
		const dot = () => bell.querySelector('.pop-dot, .btn-dot');
		assert.equal(dot(), null);
		await t.set({ dot: true });
		assert.ok(dot(), `sheet=${sheet}`);
		assert.equal(bell.getAttribute('aria-label'), 'Notifications, Unread');
		await t.set({ dotLabel: 'new messages' });
		assert.equal(bell.getAttribute('aria-label'), 'Notifications, new messages');
		await new Promise((r) => setTimeout(r, 60));
		t.flushSync();
		assert.equal(t.q('.wiggle, .nc-wiggle'), null);
		await t.set({ unread: 2 });
		assert.equal(dot(), null, 'the count takes the corner');
		assert.equal(bell.getAttribute('aria-label'), 'Notifications, 2');
	}
});

test('item: only an item with href gets the decorative chevron', () => {
	const t = render({ items: [{ ...info, href: '#a' }, resolved], open: true });
	const [linked, plain] = [t.q('[data-id="i1"]'), t.q('[data-id="r1"]')];
	assert.equal(linked.querySelector('.notif-chevron')?.getAttribute('aria-hidden'), 'true');
	assert.equal(linked.querySelector('.notif-dismiss'), null);
	assert.equal(plain.querySelector('.notif-trail'), null);
});

test('bell: the popover and the drawer bell are the same --box-md square', () => {
	const pop = render({ sheet: false }).q('[data-tsu="NotificationCenter"] [aria-haspopup="dialog"]');
	assert.ok(pop.classList.contains('trigger-box-md'), pop.className);
	const sheet = render({ sheet: true }).q('[data-tsu="NotificationCenter"] [aria-haspopup="dialog"]');
	assert.ok(sheet.classList.contains('btn-box-md'), sheet.className);
});

test('bell: unread defaults to the unread items', () => {
	const t = render({ items: [approval, info] });
	assert.equal(t.q('.pop-count').textContent, '1');
});

test('item: unread shows a Dot with a screen-reader label', async () => {
	const t = render({ kind: 'item', unread: true });
	assert.ok(t.q('.notif-dot [data-tsu="Dot"], .notif-dot span'));
	assert.equal(t.q('.notif-dot .sr-only').textContent, 'Unread');
	await t.set({ unread: false });
	assert.equal(t.q('.notif-dot'), null);
});

test('item: resolved renders the state label and no actions', () => {
	const t = render({ kind: 'item', state: 'Approved on phone', actions: approval.actions });
	assert.equal(t.q('.notif-state').textContent?.trim(), 'Approved on phone');
	assert.equal(t.qa('[data-action]').length, 0);
	assert.ok(t.q('[data-tsu="NotificationItem"]').hasAttribute('data-resolved'));
});

test('item: actions past the second go into a "More actions" menu', async () => {
	const actions = ['one', 'two', 'three', 'four'].map((id) => ({ id, label: id.toUpperCase() }));
	const t = render({ kind: 'item', actions });
	assert.deepEqual(
		t.qa('.notif-actions > [data-action], .notif-actions [data-action]').map((b) => b.dataset.action),
		['one', 'two']
	);
	const more = t.q('[aria-label="More actions"]');
	assert.ok(more);
	t.q('[data-tsu="NotificationItem"] [popover]').showPopover();
	t.flushSync();
	await t.set({});
	const rows = t.qa('[role="menuitem"]').map((r) => r.textContent?.trim());
	assert.deepEqual(rows, ['THREE', 'FOUR']);
	await t.click(t.qa('[role="menuitem"]')[1]);
	assert.deepEqual(t.logged(), [['action', 'four']]);
});

test('item: requiresConfirm needs a second click', async () => {
	const t = render({ kind: 'item', actions: approval.actions });
	await t.click(t.q('[data-action="reject"]'));
	assert.deepEqual(t.logged(), []);
	assert.match(t.q('.notif-ask').textContent ?? '', /Reject\?/);
	await t.click(t.q('[data-confirm]'));
	assert.deepEqual(t.logged(), [['action', 'reject']]);
});

test('item: requiresConfirm can be cancelled', async () => {
	const t = render({ kind: 'item', actions: approval.actions });
	await t.click(t.q('[data-action="reject"]'));
	const cancel = t.qa('.notif-actions button').find((b) => b.textContent?.trim() === 'Cancel');
	await t.click(/** @type {HTMLElement} */ (cancel));
	assert.equal(t.q('[data-confirm]'), null);
	assert.ok(t.q('[data-action="approve"]'));
	assert.deepEqual(t.logged(), []);
});

test('item: a pending action ignores a second click until it settles', async () => {
	/** @type {() => void} */
	let resolve = () => {};
	const t = render({
		kind: 'item',
		actions: approval.actions,
		onaction: () => new Promise((r) => (resolve = () => r(undefined)))
	});
	const approve = t.q('[data-action="approve"]');
	await t.click(approve);
	await t.click(t.q('[data-action="approve"]'));
	await t.click(t.q('[data-action="reject"]'));
	assert.deepEqual(t.logged(), [['action', 'approve']]);
	assert.equal(t.q('[data-action="approve"]').getAttribute('aria-busy'), 'true');
	resolve();
	await t.set({});
	await t.click(t.q('[data-action="approve"]'));
	assert.equal(t.logged().length, 2);
});

test('item: a pending action clears when the parent resolves the item', async () => {
	const t = render({ kind: 'item', actions: approval.actions, onaction: () => new Promise(() => {}) });
	await t.click(t.q('[data-action="approve"]'));
	await t.set({ state: 'Approved' });
	assert.equal(t.qa('[data-action]').length, 0);
	assert.equal(t.q('.notif-state').textContent?.trim(), 'Approved');
});

test('item: clicking the body or Enter opens it; dismiss fires ondismiss', async () => {
	const t = render({ kind: 'item', dismissable: true, text: 'Body' });
	await t.click(t.q('.notif-text'));
	const root = t.q('[data-tsu="NotificationItem"]');
	await t.key(root, 'Enter');
	await t.click(t.q('[aria-label="Dismiss"]'));
	assert.deepEqual(t.logged(), [['open'], ['open'], ['dismiss']]);
});

test('center: groups by day, labelled lists, empty state, mark all read', async () => {
	const t = render({ items: [approval, resolved, info], open: true });
	await t.set({});
	assert.deepEqual(
		t.qa('.nc-day').map((h) => h.textContent),
		['Today', 'Yesterday']
	);
	for (const ul of t.qa('.nc-list')) assert.ok(t.doc.getElementById(ul.getAttribute('aria-labelledby') ?? ''));
	assert.equal(t.q('.pop-panel').getAttribute('role'), 'dialog');
	assert.equal(t.q('.pop-panel').getAttribute('aria-label'), 'Notifications');
	await t.click(/** @type {HTMLElement} */ (t.qa('button').find((b) => b.textContent?.trim() === 'Mark all read')));
	assert.deepEqual(t.logged().at(-1), ['readall']);
	await t.set({ items: [] });
	assert.match(t.q('[data-tsu="EmptyState"]').textContent ?? '', /No notifications/);
});

test('center: headerAction adds an icon action; markAll={false} hides Mark all read', async () => {
	const t = render({ items: [approval, info], open: true, clearAll: true, markAll: false });
	await t.set({});
	const head = t.q('.nc-head');
	assert.equal(
		[...head.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Mark all read'),
		undefined
	);
	const clear = /** @type {HTMLButtonElement} */ (head.querySelector('[aria-label="Clear all"]'));
	assert.ok(clear.querySelector('svg'));
	assert.equal(clear.disabled, false);
	await t.click(clear);
	assert.deepEqual(t.logged().at(-1), ['clearall']);
	await t.set({ items: [] });
	assert.equal(/** @type {HTMLButtonElement} */ (t.q('.nc-head [aria-label="Clear all"]')).disabled, true);
});

test('center: default header keeps Mark all read and no extra action', async () => {
	const t = render({ items: [approval], open: true });
	await t.set({});
	assert.ok([...t.q('.nc-head').querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Mark all read'));
	assert.equal(t.q('.nc-head [aria-label="Clear all"]'), null);
});

test('center: opening does not mark read; opening an unread item does', async () => {
	const t = render({ items: [approval, info] });
	await t.set({ open: true });
	assert.deepEqual(t.logged(), [['openchange', true]]);
	await t.key(t.q('[data-id="a1"]'), 'Enter');
	await t.key(t.q('[data-id="i1"]'), 'Enter');
	assert.deepEqual(t.logged().slice(1), [['read', 'a1']]);
});

test('center: item actions report the item id', async () => {
	const t = render({ items: [approval], open: true });
	await t.set({});
	await t.click(t.q('[data-id="a1"] [data-action="approve"]'));
	assert.deepEqual(t.logged().at(-1), ['action', 'a1', 'approve']);
});

test('center: arrows move between items with a roving tabindex', async () => {
	const t = render({ items: [approval, resolved, info] });
	await t.set({ open: true });
	const ids = () => t.qa('[data-tsu="NotificationItem"]').map((el) => `${el.dataset.id}:${el.tabIndex}`);
	assert.deepEqual(ids(), ['a1:0', 'r1:-1', 'i1:-1']);
	assert.equal(t.doc.activeElement?.getAttribute('data-id'), 'a1');
	await t.key(/** @type {Element} */ (t.doc.activeElement), 'ArrowDown');
	assert.equal(t.doc.activeElement?.getAttribute('data-id'), 'r1');
	await t.key(/** @type {Element} */ (t.doc.activeElement), 'End');
	assert.equal(t.doc.activeElement?.getAttribute('data-id'), 'i1');
	assert.deepEqual(ids(), ['a1:-1', 'r1:-1', 'i1:0']);
	await t.key(/** @type {Element} */ (t.doc.activeElement), 'ArrowUp');
	assert.equal(t.doc.activeElement?.getAttribute('data-id'), 'r1');
});

test('center: filters narrow to unread and needs-action', async () => {
	const t = render({ items: [approval, resolved, info], filters: true });
	await t.set({ open: true });
	assert.equal(t.qa('[data-tsu="NotificationItem"]').length, 3);
	await t.click(t.q('[data-chip="unread"]'));
	assert.deepEqual(
		t.qa('[data-tsu="NotificationItem"]').map((el) => el.dataset.id),
		['a1']
	);
	await t.click(t.q('[data-chip="action"]'));
	assert.deepEqual(
		t.qa('[data-tsu="NotificationItem"]').map((el) => el.dataset.id),
		['a1']
	);
});

test('center: LoadMore pages when hasMore', async () => {
	const t = render({ items: [info], hasMore: true });
	await t.set({ open: true });
	await t.click(/** @type {HTMLElement} */ (t.q('[data-tsu="LoadMore"] button')));
	assert.deepEqual(t.logged().at(-1), ['loadmore']);
});

for (const sheet of [false, true])
	test(`center: Escape closes and returns focus to the bell (${sheet ? 'drawer' : 'popover'})`, async () => {
		const t = render({ items: [approval], sheet });
		const bell = t.q('[data-tsu="NotificationCenter"] [aria-haspopup="dialog"]');
		bell.focus();
		await t.set({ open: true });
		assert.equal(bell.getAttribute('aria-expanded'), 'true');
		const focused = /** @type {Element} */ (t.doc.activeElement);
		assert.equal(focused.getAttribute('data-id'), 'a1');
		await t.key(focused, 'Escape');
		await t.set({});
		assert.equal(t.live.open, false);
		assert.equal(bell.getAttribute('aria-expanded'), 'false');
		assert.equal(t.doc.activeElement, bell);
		assert.deepEqual(t.logged().at(-1), ['openchange', false]);
	});

for (const sheet of [false, true])
	test(`center: bell={false} renders no trigger; bind:open drives a ${sheet ? 'bottom' : 'side'} Drawer and focus returns to the opener`, async () => {
		const t = render({ items: [approval], bell: false, sheet });
		assert.equal(t.qa('[data-tsu="NotificationCenter"] [aria-haspopup]').length, 0, 'no bell');
		assert.equal(t.qa('.pop-panel').length, 0, 'no popover');
		const opener = t.q('#outside');
		opener.focus();
		await t.set({ open: true });
		const dialog = t.q('dialog.drawer');
		assert.ok(dialog.hasAttribute('open'));
		assert.equal(dialog.dataset.side, sheet ? 'bottom' : 'right');
		assert.equal(t.doc.activeElement?.getAttribute('data-id'), 'a1');
		const close = /** @type {HTMLElement} */ (t.qa('button').find((b) => b.getAttribute('aria-label') === 'Close notifications'));
		await t.click(close);
		await t.set({});
		assert.equal(t.live.open, false);
		assert.ok(!dialog.hasAttribute('open'));
		assert.equal(t.doc.activeElement, opener);
		assert.deepEqual(t.logged().at(-1), ['openchange', false]);
	});

const tabs = [
	{ id: 'waiting', label: 'Waiting', count: 1 },
	{ id: 'old', label: 'Old', disabled: true },
	{ id: 'news', label: 'News' }
];
const itemsByTab = { waiting: [approval, resolved], news: [info] };
const tabbed = { tabs, itemsByTab, items: itemsByTab.waiting, unread: 4 };

for (const [name, init] of /** @type {const} */ ([
	['popover', { sheet: false }],
	['sheet', { sheet: true }],
	['side drawer', { bell: false }]
]))
	test(`center: tabs sit under the header and name the list as their panel (${name})`, async () => {
		const t = render({ ...tabbed, ...init, filters: true });
		await t.set({ open: true });
		const tab = t.q('[role="tab"][aria-selected="true"]');
		const panel = t.q('[role="tabpanel"]');
		assert.equal(t.qa('[role="tabpanel"]').length, 1);
		assert.ok(panel.classList.contains('nc-body'));
		assert.match(tab.textContent ?? '', /Waiting/);
		assert.equal(panel.getAttribute('aria-labelledby'), tab.id);
		assert.equal(t.doc.getElementById(tab.id), tab);
		assert.equal(tab.getAttribute('aria-controls'), panel.id);
		assert.equal(t.q('[role="tablist"]').getAttribute('aria-label'), 'Notifications');
		assert.deepEqual(
			[...(t.q('.nc-head').parentElement?.children ?? [])].slice(0, 3).map((el) => el.classList[0]),
			['nc-head', 'nc-tabs', 'nc-filters']
		);
		assert.equal(t.q('.nc-head [data-tsu="Badge"]'), null, 'the tabs carry the counts');
		if (name !== 'side drawer') assert.equal(t.q('.pop-count, .btn-count').textContent, '4');

		await t.click(t.qa('[role="tab"]')[2]);
		await t.set({});
		assert.equal(t.live.tab, 'news');
		assert.deepEqual(t.logged(), [['openchange', true], ['tabchange', 'news']]);
		assert.equal(t.q('[role="tabpanel"]'), panel);
		assert.equal(panel.getAttribute('aria-labelledby'), t.qa('[role="tab"]')[2].id);
		assert.deepEqual(t.qa('[data-tsu="NotificationItem"]').map((el) => el.dataset.id), ['i1']);
	});

test('center: arrows in the strip move between tabs, focus stays there and Escape closes', async () => {
	for (const sheet of [false, true]) {
		const t = render({ ...tabbed, sheet });
		await t.set({ open: true });
		const [waiting, , news] = t.qa('[role="tab"]');
		waiting.focus();
		await t.key(waiting, 'ArrowDown');
		assert.equal(t.doc.activeElement, waiting);
		await t.key(waiting, 'ArrowRight');
		await t.set({});
		assert.equal(t.doc.activeElement, news);
		await t.key(news, 'Home');
		await t.set({});
		assert.equal(t.doc.activeElement, waiting);
		assert.deepEqual(t.logged().slice(1), [['tabchange', 'news'], ['tabchange', 'waiting']]);
		await t.key(waiting, 'Escape');
		await t.set({});
		assert.equal(t.live.open, false);
	}
});

test('center: the parent can set the tab; that reports no change', async () => {
	const t = render({ ...tabbed, tab: 'news', items: [] });
	await t.set({ open: true });
	const panel = t.q('[role="tabpanel"]');
	assert.equal(panel.getAttribute('aria-labelledby'), t.qa('[role="tab"]')[2].id);
	assert.equal(panel.tabIndex, 0, 'an empty panel is a tab stop');
	await t.set({ tab: 'waiting', items: itemsByTab.waiting });
	assert.equal(panel.getAttribute('aria-labelledby'), t.qa('[role="tab"]')[0].id);
	assert.equal(panel.tabIndex, -1);
	assert.deepEqual(t.logged(), [['openchange', true]]);
});

test('center: without tabs there is no strip, no tabpanel, and the title keeps its count', async () => {
	const t = render({ items: [approval], open: true });
	await t.set({});
	assert.equal(t.q('.nc-tabs, [role="tablist"], [role="tabpanel"], .nc-body[id], .nc-body[aria-labelledby]'), null);
	assert.equal(t.q('.nc-head [data-tsu="Badge"]').textContent?.trim(), '1');
});

const rows = ['one', 'two', 'three'].map((id) => ({ ...approval, id }));
const drop = (/** @type {any[]} */ list, /** @type {string} */ id) => list.filter((i) => i.id !== id);

for (const sheet of [false, true])
	test(`center: answering a row moves focus to the next, then the previous, then the list (${sheet ? 'sheet' : 'popover'})`, async () => {
		const t = render({ items: rows, sheet, answer: drop });
		await t.set({ open: true });
		const answer = async (/** @type {string} */ id, /** @type {string} */ action = 'approve') => {
			const button = t.q(`[data-id="${id}"] [data-action="${action}"]`);
			button.focus();
			await t.click(button);
			await t.set({});
		};
		const focused = () => /** @type {HTMLElement} */ (t.doc.activeElement);
		await answer('two');
		assert.equal(focused().dataset.id, 'three');
		await answer('three', 'reject');
		await t.click(t.q('[data-confirm]'));
		await t.set({});
		assert.equal(focused().dataset.id, 'one');
		await answer('one');
		assert.ok(focused().classList.contains('nc-body'));
	});

test('center: a row that goes away without focus leaves focus alone', async () => {
	const t = render({ items: rows });
	await t.set({ open: true });
	const button = t.q('[data-id="one"] [data-action="approve"]');
	button.focus();
	await t.set({ items: drop(rows, 'two') });
	assert.equal(t.doc.activeElement, button);
	t.q('#outside').focus();
	await t.set({ items: drop(rows, 'one') });
	assert.equal(t.doc.activeElement, t.q('#outside'));
});

test('center: a focused row that is resolved in place keeps focus', async () => {
	const t = render({ items: rows, answer: (/** @type {any[]} */ list, /** @type {string} */ id) => list.map((i) => (i.id === id ? { ...i, state: 'Approved' } : i)) });
	await t.set({ open: true });
	const button = t.q('[data-id="two"] [data-action="approve"]');
	button.focus();
	await t.click(button);
	await t.set({});
	assert.equal(t.doc.activeElement?.getAttribute('data-id'), 'two');
});

test('center: an unsorted list may come back to a day', async () => {
	const t = render({ items: [approval, info, resolved], open: true });
	await t.set({});
	assert.deepEqual(t.qa('.nc-day').map((h) => h.textContent), ['Today', 'Yesterday', 'Today']);
	assert.deepEqual(t.qa('[data-tsu="NotificationItem"]').map((el) => el.dataset.id), ['a1', 'i1', 'r1']);
});

test('center: day headings and relative times follow setLabels and the page language', async () => {
	const old = { ...info, id: 'o1', time: new Date(2020, 2, 4, 12).getTime() };
	const items = [{ ...resolved, time: Date.now() }, info, old];
	const t = render({ items, open: true });
	await t.set({});
	const days = () => t.qa('.nc-day').map((h) => h.textContent);
	const times = () => t.qa('.notif-time').map((h) => h.textContent?.trim());
	assert.deepEqual(days(), ['Today', 'Yesterday', 'Wednesday, Mar 4, 2020']);
	assert.match(times()[0] ?? '', /^\d+s ago$/);

	t.w.__fixture.setLabels({
		today: 'Aujourd’hui',
		yesterday: () => 'Hier',
		dateLocale: 'fr',
		timeAgo: (/** @type {string} */ d) => `il y a ${d}`,
		timeSeconds: (/** @type {number} */ n) => `${n} s`,
		timeDays: (/** @type {number} */ n) => `${n} j`
	});
	await t.set({});
	assert.deepEqual(days(), ['Aujourd’hui', 'Hier', 'mercredi 4 mars 2020']);
	assert.match(times()[0] ?? '', /^il y a \d+ s$/);
	assert.equal(times()[1], 'il y a 1 j');

	for (const [lang, day] of [['de', /^Mittwoch/], ['fr_FR', /^Wednesday/]]) {
		const page = render({ items: [], open: true });
		page.doc.documentElement.lang = /** @type {string} */ (lang);
		await page.set({ items: [old] });
		assert.match(page.q('.nc-day').textContent ?? '', /** @type {RegExp} */ (day));
	}
});

test('dayLabel: today, yesterday, then a weekday date', () => {
	const ref = new Date(2026, 10, 16, 9);
	assert.equal(dayLabel(new Date(2026, 10, 16, 0, 5), ref), 'Today');
	assert.equal(dayLabel(new Date(2026, 10, 15, 23), ref), 'Yesterday');
	assert.match(dayLabel(new Date(2026, 10, 10), ref), /10/);
	assert.match(dayLabel(new Date(2025, 0, 2), ref), /2025/);
});

test('items of a group stand under its heading, before the days, and fixed ones have no dismiss button', async () => {
	const now = Date.now();
	const f = render({
		open: true,
		dismissable: true,
		log: [],
		items: [
			{ id: 'w', title: 'Allow?', time: now - 3 * 86_400_000, group: 'Waiting for you', fixed: true },
			{ id: 'n', title: 'Backup finished', time: now }
		]
	});
	const groups = f
		.qa('.nc-group')
		.map((g) => [g.querySelector('h3')?.textContent, g.querySelectorAll('li').length]);
	assert.deepEqual(groups, [
		['Waiting for you', 1],
		['Today', 1]
	]);
	assert.equal(f.q('[data-id="w"] .notif-dismiss'), null);
	assert.ok(f.q('[data-id="n"] .notif-dismiss'));
});

const compactRow = () =>
	render({
		kind: 'item',
		compact: true,
		log: [],
		text: 'rm -rf build',
		href: '#x',
		actions: [
			{ id: 'allow', label: 'Allow' },
			{ id: 'drop', label: 'Drop', variant: 'danger', requiresConfirm: true }
		]
	});

test('a compact row has its actions as links beside the text and no arrow', async () => {
	const f = compactRow();
	assert.equal(f.q('.notif-chevron'), null);
	assert.equal(f.qa('.notif-line .btn-link').length, 2);
	await f.click(f.q('[data-action="allow"]'));
	assert.deepEqual(f.logged(), [['action', 'allow']]);
	await f.set({ state: 'Allowed' });
	assert.equal(f.q('.notif-links'), null);
	assert.match(f.q('.notif-line').textContent ?? '', /Allowed/);
});

test('a compact row asks before a confirmed action', async () => {
	const f = compactRow();
	await f.click(f.q('[data-action="drop"]'));
	assert.deepEqual(f.logged(), []);
	await f.click(f.q('[data-confirm]'));
	assert.deepEqual(f.logged(), [['action', 'drop']]);
});
