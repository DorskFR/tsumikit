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

test('inline NavBar labels drop under their icon on a phone instead of truncating', { skip }, async () => {
	const [bundle, styles] = await Promise.all([
		buildFixture('mount-navbar-inline.js'),
		Promise.all(
			['tokens', 'themes', 'reset', 'utilities'].map((f) =>
				readFile(new URL(`../src/lib/styles/${f}.css`, import.meta.url), 'utf8')
			)
		).then((parts) => parts.join('\n'))
	]);
	const instance = await browser.launch();
	try {
		for (const width of [320, 390, 1024]) {
			const page = await instance.newPage({ viewport: { width, height: 600 } });
			await page.setContent(
				`<!doctype html><html data-theme="dark"><head><style>${styles}</style></head><body></body></html>`
			);
			await page.addScriptTag({ content: bundle });
			const labels = await page.evaluate(() => {
				const { mount, flushSync, NavBar } = /** @type {any} */ (globalThis).__fixture;
				mount(NavBar, {
					target: document.body,
					props: {
						label: 'Project',
						orientation: 'inline',
						value: 'deploys',
						items: [
							{ value: 'overview', label: 'Overview', icon: 'home' },
							{ value: 'deploys', label: 'Deploys', icon: 'git-commit', badge: 2 },
							{ value: 'logs', label: 'Logs', icon: 'file-text' },
							{ value: 'settings', label: 'Settings', icon: 'settings' }
						]
					}
				});
				flushSync();
				return [...document.querySelectorAll('.navbar-label')].map((el) => {
					const link = /** @type {HTMLElement} */ (el.closest('.navbar-link')).getBoundingClientRect();
					const box = el.getBoundingClientRect();
					return {
						text: el.textContent,
						cut: el.scrollWidth - el.clientWidth,
						inside: box.left >= link.left - 0.5 && box.right <= link.right + 0.5
					};
				});
			});
			for (const l of labels) {
				assert.ok(l.cut <= 0, `${width}px: ${l.text} is cut by ${l.cut}px`);
				assert.ok(l.inside, `${width}px: ${l.text} spills out of its item`);
			}
			await page.close();
		}
	} finally {
		await instance.close();
	}
});
