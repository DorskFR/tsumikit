import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';
import { openPages, skip } from './helpers/browser.js';

const [bundle, styles] = await Promise.all([
	buildFixture('mount-voice-bead.js'),
	Promise.all(
		['tokens', 'themes', 'reset', 'utilities'].map((f) =>
			readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
		)
	).then((parts) => parts.join('\n'))
]);

/** @param {{ newPage: (o?: Record<string, unknown>) => Promise<any> }} pages @param {Record<string, unknown>} [options] */
async function open(pages, options) {
	const page = await pages.newPage(options);
	/** @type {string[]} */
	const errors = [];
	page.on('pageerror', (/** @type {Error} */ e) => errors.push(e.message));
	await page.setContent(
		`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
	);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(() => {
		const g = /** @type {any} */ (globalThis);
		g.loud = 0;
		g.drawn = {};
		const put = CanvasRenderingContext2D.prototype.putImageData;
		CanvasRenderingContext2D.prototype.putImageData = function (/** @type {any[]} */ ...a) {
			const id = this.canvas.parentElement?.id ?? '';
			g.drawn[id] = (g.drawn[id] ?? 0) + 1;
			return put.apply(this, /** @type {any} */ (a));
		};
		const { mount, flushSync, Fixture } = g.__fixture;
		g.bead = mount(Fixture, { target: document.body });
		flushSync();
	});
	/** Pictures drawn of `id` in `ms`. @param {string} id @param {number} ms */
	const drawn = async (id, ms) => {
		const count = () => page.evaluate((/** @type {string} */ i) => /** @type {any} */ (globalThis).drawn[i] ?? 0, id);
		const before = await count();
		await page.waitForTimeout(ms);
		return (await count()) - before;
	};
	const set = (/** @type {Record<string, unknown>} */ to, loud = 0) =>
		page.evaluate(
			(/** @type {[Record<string, unknown>, number]} */ [t, l]) => {
				const g = /** @type {any} */ (globalThis);
				g.loud = l;
				g.bead.set(t);
			},
			/** @type {[Record<string, unknown>, number]} */ ([to, loud])
		);
	return { page, drawn, set, errors };
}

test('a bead moves with the sound and is still when it is quiet', { skip }, async () => {
	const pages = openPages();
	try {
		const { drawn, set, errors } = await open(pages);
		assert.equal(await drawn('first', 300), 0, 'nothing going on, nothing drawn');
		await set({ first: 'listening', second: 'working' }, 0.7);
		const heard = await drawn('first', 1000);
		assert.ok(heard > 8 && heard <= 18, `about 16 pictures a second at most (${heard})`);
		const swirl = await drawn('second', 1000);
		assert.ok(swirl > 3 && swirl <= 10, `a swirl takes half of that (${swirl})`);
		await set({}, 0.02);
		await new Promise((r) => setTimeout(r, 3500));
		assert.equal(await drawn('first', 500), 0, 'the noise of a room moves nothing');
		await new Promise((r) => setTimeout(r, 2500));
		assert.equal(await drawn('second', 500), 0, 'the swirl of another one rests with it');
		await set({}, 0.7);
		assert.ok((await drawn('first', 500)) > 4, 'it is back with the sound');
		assert.ok((await drawn('second', 500)) > 2, 'and so is the swirl');
		assert.deepEqual(errors, []);
	} finally {
		await pages.close();
	}
});

test('a bead draws half as often behind another window and while the page is late', { skip }, async () => {
	const pages = openPages();
	try {
		const { page, drawn, set } = await open(pages);
		await set({ first: 'speaking' }, 0.7);
		const front = await drawn('first', 2000);
		await page.evaluate(() => void (document.hasFocus = () => false));
		await page.waitForTimeout(100);
		const behind = await drawn('first', 2000);
		assert.ok(behind > 8 && behind <= 17 && behind < front * 0.75, `half of ${front} (${behind})`);
		await page.evaluate(() => {
			document.hasFocus = () => true;
			const g = /** @type {any} */ (globalThis);
			g.busy = setInterval(() => {
				const until = performance.now() + 90;
				while (performance.now() < until);
			}, 100);
		});
		await page.waitForTimeout(300);
		const late = await drawn('first', 2000);
		assert.ok(late <= 17, `calm while late (${late})`);
		await page.evaluate(() => clearInterval(/** @type {any} */ (globalThis).busy));
		await page.waitForTimeout(2300);
		assert.ok((await drawn('first', 2000)) > late, 'and back once it keeps up');
	} finally {
		await pages.close();
	}
});

test('a bead draws every beat of a voice, and only what can be seen while it comes to rest', { skip }, async () => {
	const pages = openPages();
	try {
		const { page } = await open(pages);
		await page.waitForTimeout(200);
		const { voice, rest, after } = await page.evaluate(() => {
			const g = /** @type {any} */ (globalThis);
			let clock = performance.now();
			/** @type {{ id: number, at: number, run: () => void }[]} */
			let queue = [];
			let ids = 0;
			performance.now = () => clock;
			document.hasFocus = () => true;
			g.setTimeout = (/** @type {() => void} */ run, ms = 0) => {
				queue.push({ id: ++ids, at: clock + ms, run });
				return ids;
			};
			g.clearTimeout = (/** @type {number} */ id) => {
				queue = queue.filter((x) => x.id !== id);
			};
			const pictures = (/** @type {number} */ ms) => {
				const before = g.drawn.first ?? 0;
				const end = clock + ms;
				for (;;) {
					queue.sort((a, b) => a.at - b.at);
					const next = queue[0];
					if (!next || next.at > end) break;
					queue.shift();
					clock = next.at;
					next.run();
				}
				clock = end;
				return (g.drawn.first ?? 0) - before;
			};
			g.loud = 0.7;
			g.bead.set({ first: 'speaking' });
			g.__fixture.flushSync();
			pictures(1000);
			const voice = pictures(2000);
			g.loud = 0;
			pictures(700);
			return { voice, rest: pictures(1000), after: pictures(1000) };
		});
		assert.ok(voice >= 31, `every beat while it speaks (${voice})`);
		assert.ok(rest > 3 && rest <= 11, `fewer while it comes to rest (${rest})`);
		assert.equal(after, 0);
	} finally {
		await pages.close();
	}
});

test('with reduced motion a bead is one still picture for each state', { skip }, async () => {
	const pages = openPages();
	try {
		const { drawn, set, page } = await open(pages, { reducedMotion: 'reduce' });
		await set({ first: 'speaking', second: 'working' }, 0.8);
		await page.waitForTimeout(100);
		assert.equal(await drawn('first', 500), 0);
		assert.equal(await drawn('second', 100), 0);
		const looks = await page.evaluate(() =>
			[...document.querySelectorAll('#all canvas')].map((c) => /** @type {HTMLCanvasElement} */ (c).toDataURL())
		);
		assert.equal(new Set(looks).size, 7, 'every state has a picture of its own');
	} finally {
		await pages.close();
	}
});

test('a bead takes its colour from the theme, shows its words, and leaves the click to its button', { skip }, async () => {
	const pages = openPages();
	try {
		const { page, set } = await open(pages, { reducedMotion: 'reduce' });
		const look = () => page.evaluate(() => /** @type {HTMLCanvasElement} */ (document.querySelector('#first canvas')).toDataURL());
		const words = page.locator('#first .words');
		const opaque = (/** @type {string} */ to) =>
			page.waitForFunction((/** @type {string} */ t) => getComputedStyle(/** @type {Element} */ (document.querySelector('#first .words'))).opacity === t, to, { timeout: 5000 });
		await set({ label: 'Super' });
		assert.equal(await words.innerText(), 'Super');
		await opaque('1');
		const { left, right } = await page.evaluate(() => {
			const box = (/** @type {string} */ q) => /** @type {Element} */ (document.querySelector(q)).getBoundingClientRect();
			return { left: box('#first .words').left, right: box('#first canvas').left };
		});
		assert.ok(left < right, 'the words are on the left');
		await set({});
		await opaque('0');
		const amber = await look();
		await page.evaluate(() => document.documentElement.style.setProperty('--c-amber', 'oklch(0.7 0.2 250)'));
		await page.waitForTimeout(50);
		assert.notEqual(await look(), amber, 'another theme, another colour');
		const clicked = await page.evaluate(() => {
			const c = /** @type {Element} */ (document.querySelector('#first canvas')).getBoundingClientRect();
			return document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)?.id;
		});
		assert.equal(clicked, 'tap');
	} finally {
		await pages.close();
	}
});
