import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildFixture } from './fixtures/build.mjs';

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

/**
 * @typedef {{ left: number, right: number, height: number }} Box
 * @typedef {{ rect: Box, startEdge: number, spill: number, radii: string[], labels: string[] }} Segment
 * @typedef {{ box: Box, group: Box, scroll: number, edge: number, segs: Segment[] }} Measured
 */

test('segments join on one divider, round only the outer corners, never overflow and collapse in a narrow container', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-button-group-layout.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		const page = await instance.newPage({ viewport: { width: 1200, height: 800 } });
		await page.setContent(
			`<!doctype html><html data-theme="dark" data-mode="dark"><head><style>${styles}</style></head><body></body></html>`
		);
		await page.addScriptTag({ content: bundle });
		const got = await page.evaluate(() => {
			const { mount, flushSync, Fixture } = /** @type {any} */ (globalThis).__fixture;
			mount(Fixture, { target: document.body });
			flushSync();
			const measure = (/** @type {string} */ id) => {
				const box = /** @type {HTMLElement} */ (document.getElementById(id));
				const group = /** @type {HTMLElement} */ (box.querySelector('[data-tsu="ButtonGroup"]'));
				const segs = /** @type {HTMLElement[]} */ (Array.from(group.children));
				return {
					box: box.getBoundingClientRect().toJSON(),
					group: group.getBoundingClientRect().toJSON(),
					scroll: group.scrollWidth - group.clientWidth,
					edge: Number.parseFloat(getComputedStyle(segs[0]).borderRightWidth),
					segs: segs.map((s) => {
						const cs = getComputedStyle(s);
						return {
							rect: s.getBoundingClientRect().toJSON(),
						startEdge: Number.parseFloat(cs.borderLeftWidth),
						spill: Math.max(
							0,
							...Array.from(s.querySelectorAll('[data-label]'), (l) => l.getBoundingClientRect().right - s.getBoundingClientRect().right)
						),
							radii: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius],
							labels: Array.from(s.querySelectorAll('[data-label]'), (l) => getComputedStyle(l).display)
						};
					})
				};
			};
			return { plain: measure('plain'), row: measure('row'), narrow: measure('narrow'), cq: measure('cq') };
		});

		/** @type {{ plain: Measured, row: Measured, narrow: Measured, cq: Measured }} */
		const { plain, row, narrow, cq } = got;
		assert.ok(plain.edge > 0);
		for (let i = 1; i < plain.segs.length; i++) {
			const overlap = plain.segs[i - 1].rect.right - plain.segs[i].rect.left;
			assert.ok(Math.abs(overlap) < 0.01, `segment ${i} abuts its neighbour without overlap (${overlap})`);
			assert.equal(plain.segs[i].startEdge, 0, `segment ${i} drops its inline-start edge so one divider shows`);
			assert.equal(plain.segs[i].rect.height, plain.segs[0].rect.height);
		}
		const [first, mid, last] = plain.segs;
		assert.notEqual(first.radii[0], '0px');
		assert.equal(first.radii[1], '0px');
		assert.equal(first.radii[2], '0px');
		assert.notEqual(first.radii[3], '0px');
		assert.deepEqual(mid.radii, ['0px', '0px', '0px', '0px']);
		assert.equal(last.radii[0], '0px');
		assert.notEqual(last.radii[1], '0px');
		assert.notEqual(last.radii[2], '0px');
		assert.equal(last.radii[3], '0px');
		assert.ok(plain.segs.every((s) => s.labels.every((d) => d !== 'none')), 'labels shown by default');

		const natural = plain.group.right - plain.group.left;
		assert.ok(Math.abs(row.group.right - row.group.left - natural) < 0.5, `beside a long title the group keeps its natural width (${row.group.right - row.group.left} vs ${natural})`);
		assert.ok(row.segs.every((s) => s.spill <= 0), `no segment label spills beside a long title ${JSON.stringify(row.segs.map((s) => s.spill))}`);

		assert.ok(narrow.group.right <= narrow.box.right + 0.5, 'group stays inside a 14rem box');
		assert.ok(narrow.segs.every((s) => s.rect.right <= narrow.box.right + 0.5), 'no segment escapes the box');
		assert.ok(narrow.scroll <= 0, 'no horizontal overflow');

		assert.ok(cq.segs.every((s) => s.labels.every((d) => d === 'none')), 'labels collapse inside a 20rem container');
		assert.ok(cq.group.right <= cq.box.right + 0.5);
	} finally {
		await instance.close();
	}
});
