import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildFixture } from './fixtures/build.mjs';

const bundle = await buildFixture('BadgeSiblingMount.js');
const INTERACTIVE = 'button,a[href],input,select,textarea,[role=button]';

function render() {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true,
		url: 'http://localhost/'
	});
	dom.window.eval(bundle);
	const { mount, flushSync, Fixture } = dom.window.__fixture;
	/** @type {string[]} */
	const log = [];
	mount(Fixture, { target: dom.window.document.body, props: { log } });
	flushSync();
	const doc = dom.window.document;
	/** @type {(Element | null)[]} */
	const navigations = [];
	doc.addEventListener('click', (e) => {
		const a = /** @type {Element} */ (e.target).closest('a[href]');
		if (a) navigations.push(a);
		e.preventDefault();
	});
	const badge = (/** @type {string} */ id) => {
		const host = /** @type {HTMLElement} */ (doc.getElementById(id) ?? doc.querySelector(`[data-tsu="Badge"]:has(#${id})`));
		return /** @type {HTMLElement} */ (host.closest('[data-tsu="Badge"]'));
	};
	return { doc, log, navigations, badge };
}

test('no interactive element is nested inside another', () => {
	const ui = render();
	const nested = [...ui.doc.querySelectorAll(INTERACTIVE)].filter((el) => el.parentElement?.closest(INTERACTIVE));
	assert.deepEqual(nested.map((el) => el.outerHTML), []);
});

test('a clickable removable badge renders the main control and the action as siblings in a span', () => {
	const ui = render();
	for (const id of ['link', 'btn', 'ext']) {
		const badge = ui.badge(id);
		assert.equal(badge.tagName, 'SPAN', id);
		assert.ok(badge.classList.contains('badge'), id);
		assert.ok(badge.classList.contains('interactive'), id);
		const main = /** @type {HTMLElement} */ (badge.querySelector('.main'));
		const action = /** @type {HTMLElement} */ (badge.querySelector('button.action'));
		assert.ok(main && action, id);
		assert.equal(main.parentElement, action.parentElement, id);
		assert.equal(main.id, id);
	}
	const link = ui.badge('link').querySelector('.main');
	assert.equal(link?.tagName, 'A');
	assert.equal(link?.getAttribute('href'), '#tag-x');
	const ext = ui.badge('ext').querySelector('.main');
	assert.equal(ext?.getAttribute('target'), '_blank');
	assert.equal(ext?.getAttribute('rel'), 'noopener noreferrer');
	assert.ok(ui.badge('ext').querySelector(':scope > .badge-ink > .main'));
	const btn = ui.badge('btn').querySelector('.main');
	assert.equal(btn?.tagName, 'BUTTON');
	assert.equal(btn?.getAttribute('type'), 'button');
});

test('clicking × on a link badge removes without navigating', () => {
	const ui = render();
	/** @type {HTMLElement} */ (ui.badge('link').querySelector('button.action')).click();
	assert.deepEqual(ui.log, ['remove-link']);
	assert.deepEqual(ui.navigations, []);
	/** @type {HTMLElement} */ (ui.badge('ext').querySelector('button.action')).click();
	assert.deepEqual(ui.log, ['remove-link', 'action-ext']);
	assert.deepEqual(ui.navigations, []);
	/** @type {HTMLElement} */ (ui.badge('link').querySelector('.main')).click();
	assert.equal(ui.navigations.length, 1);
});

test('clicking × on a button badge does not fire the main action', () => {
	const ui = render();
	/** @type {HTMLElement} */ (ui.badge('btn').querySelector('button.action')).click();
	assert.deepEqual(ui.log, ['remove-btn']);
	/** @type {HTMLElement} */ (ui.badge('btn').querySelector('.main')).click();
	assert.deepEqual(ui.log, ['remove-btn', 'main-btn']);
});

test('static and action-less badges keep their single-element markup', () => {
	const ui = render();
	const stat = ui.badge('static');
	assert.equal(stat.tagName, 'SPAN');
	assert.equal(stat.querySelector('.main'), null);
	assert.ok(stat.querySelector(':scope > button.action'));
	const plain = ui.badge('plain-link');
	assert.equal(plain.tagName, 'A');
	assert.equal(plain.getAttribute('href'), '#plain');
	assert.equal(plain.querySelector('.main'), null);
});
