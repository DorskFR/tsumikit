import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFloor, listShowcases, RULES } from './audit.mjs';

export { RULES };

export const VIEWPORTS = {
	phone: { name: 'phone', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
	desktop: { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false }
};

const BUSY =
	'[aria-busy="true"], [role="progressbar"]:not([aria-valuenow]), [data-tsu="Spinner"], [data-tsu="Skeleton"], .spinner, .skeleton';

/**
 * @typedef {{ rule: string, key: string, message: string, rect?: { x: number, y: number, w: number, h: number }, page: string, viewport: string }} Finding
 * @typedef {{ name: string, path: string, viewports?: string[], steps?: (page: any) => Promise<void> }} PageSpec
 * @typedef {{
 *   base: string,
 *   pages: PageSpec[],
 *   sources?: string[],
 *   viewports?: (keyof typeof VIEWPORTS | typeof VIEWPORTS.phone)[],
 *   ignore?: string[],
 *   ignoreErrors?: (string | RegExp)[],
 *   maxActionRows?: number,
 *   minTarget?: number,
 *   settle?: number,
 *   storageState?: string,
 *   setup?: (context: any) => Promise<void>,
 *   regions?: string,
 *   allowShowcase?: boolean,
 *   showcase?: { selector: string, reason: string }[],
 * }} FloorConfig
 * @typedef {{ page: string, viewport: string, region: string, reason: string, busy: number }} Showcase
 */

/** @param {string} file */
export async function loadConfig(file) {
	const path = resolve(file);
	if (!existsSync(path)) throw new Error(`no config at ${file}`);
	const config = /** @type {FloorConfig} */ ((await import(pathToFileURL(path).href)).default);
	if (!config?.base || !Array.isArray(config.pages) || config.pages.length === 0)
		throw new Error(`${file} needs a default export with "base" and a non-empty "pages"`);
	const names = new Set();
	for (const page of config.pages) {
		if (!page.name || !page.path) throw new Error(`${file}: every page needs "name" and "path"`);
		if (names.has(page.name)) throw new Error(`${file}: page name "${page.name}" is used twice`);
		names.add(page.name);
	}
	if (config.regions !== undefined && (typeof config.regions !== 'string' || !config.regions.trim())) throw new Error(`${file}: "regions" must be a selector`);
	if (config.showcase !== undefined) {
		if (!Array.isArray(config.showcase)) throw new Error(`${file}: "showcase" must be a list of { selector, reason }`);
		if (config.showcase.length && !config.allowShowcase) throw new Error(`${file}: "showcase" needs "allowShowcase: true"`);
		for (const s of config.showcase) {
			if (!s?.selector || typeof s.selector !== 'string') throw new Error(`${file}: every showcase needs a "selector"`);
			if (typeof s.reason !== 'string' || !s.reason.trim()) throw new Error(`${file}: showcase "${s.selector}" needs a "reason"`);
		}
	}
	return { config, dir: dirname(path) };
}

/** @param {string} dir */
async function loadChromium(dir) {
	const require = createRequire(join(dir, 'floor.config.mjs'));
	for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
		for (const locate of [() => pathToFileURL(require.resolve(name)).href, () => name]) {
			try {
				const mod = await import(locate());
				const chromium = mod.chromium ?? mod.default?.chromium;
				if (chromium) return chromium;
			} catch {}
		}
	}
	throw new Error('playwright is not installed here: add playwright or @playwright/test as a dev dependency');
}

/** @param {Finding} f */
export function findingKey(f) {
	return `${f.page}|${f.viewport}|${f.key}`;
}

/** @param {string} file */
export function readBaseline(file) {
	if (!existsSync(file)) return [];
	const data = JSON.parse(readFileSync(file, 'utf8'));
	return /** @type {{ key: string, reason: string }[]} */ (data.accepted ?? []);
}

/**
 * @param {string} file
 * @param {{ key: string, reason: string }[]} accepted
 */
export function writeBaseline(file, accepted) {
	const sorted = [...accepted].sort((a, b) => a.key.localeCompare(b.key));
	writeFileSync(file, `${JSON.stringify({ accepted: sorted }, null, '\t')}\n`);
}

/** Runs inside the page: the rendered DOM with every readable stylesheet inlined and no scripts. */
function snapshot() {
	const css = [...document.styleSheets]
		.map((sheet) => {
			try {
				return [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
			} catch {
				return '';
			}
		})
		.join('\n');
	const doc = /** @type {HTMLElement} */ (document.documentElement.cloneNode(true));
	for (const el of doc.querySelectorAll('script, style, link[rel="stylesheet"], link[rel="modulepreload"]')) el.remove();
	const style = document.createElement('style');
	style.textContent = css;
	doc.querySelector('head')?.append(style);
	return `<!doctype html>${doc.outerHTML}`;
}

/**
 * @param {any} page
 * @param {Finding[]} findings
 * @param {string} file
 */
async function screenshot(page, findings, file) {
	await page.evaluate((/** @type {{ rect?: { x: number, y: number, w: number, h: number } }[]} */ boxes) => {
		const layer = document.createElement('div');
		layer.id = '__floor';
		layer.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
		boxes.forEach((b, i) => {
			if (!b.rect) return;
			const box = document.createElement('div');
			box.style.cssText = `position:absolute;left:${b.rect.x}px;top:${b.rect.y}px;width:${b.rect.w}px;height:${b.rect.h}px;outline:2px solid #ff2d55;outline-offset:1px`;
			const tag = document.createElement('span');
			tag.textContent = String(i + 1);
			tag.style.cssText = 'position:absolute;left:0;top:0;background:#ff2d55;color:#fff;font:700 11px/1 sans-serif;padding:2px 4px';
			box.append(tag);
			layer.append(box);
		});
		(document.querySelector('dialog:modal') ?? document.body).append(layer);
	}, findings);
	mkdirSync(dirname(file), { recursive: true });
	await page.screenshot({ path: file });
	await page.evaluate(() => document.getElementById('__floor')?.remove());
}

/**
 * @param {FloorConfig} config
 * @param {{ dir: string, out: string, pages?: string[], viewports?: string[], base?: string, snapshots?: boolean, log?: (line: string) => void }} options
 */
export async function runFloor(config, options) {
	const chromium = await loadChromium(options.dir);
	const base = (options.base ?? config.base).replace(/\/$/, '');
	const origin = new URL(base).origin;
	const viewports = (config.viewports ?? ['phone', 'desktop'])
		.map((v) => (typeof v === 'string' ? VIEWPORTS[v] : v))
		.filter((v) => !options.viewports?.length || options.viewports.includes(v.name));
	const pages = config.pages.filter((p) => !options.pages?.length || options.pages.includes(p.name));
	const ignoreErrors = (config.ignoreErrors ?? []).map((p) => (typeof p === 'string' ? new RegExp(p) : p));
	const auditOptions = {
		maxActionRows: config.maxActionRows,
		minTarget: config.minTarget,
		ignore: config.ignore,
		regions: config.regions,
		allowShowcase: config.allowShowcase ?? false,
		showcase: config.showcase ?? []
	};
	/** @type {Finding[]} */
	const findings = [];
	/** @type {Showcase[]} */
	const showcases = [];
	/** @type {string[]} */
	const shots = [];
	const browser = await chromium.launch();
	try {
		await Promise.all(viewports.map(async (viewport) => {
			const { name: viewportName, ...device } = viewport;
			for (const spec of pages) {
				if (spec.viewports && !spec.viewports.includes(viewportName)) continue;
				const context = await browser.newContext({
					viewport: { width: device.width, height: device.height },
					deviceScaleFactor: device.deviceScaleFactor,
					isMobile: device.isMobile,
					hasTouch: device.hasTouch,
					storageState: config.storageState ? resolve(options.dir, config.storageState) : undefined,
					ignoreHTTPSErrors: true
				});
				if (config.setup) await config.setup(context);
				const page = await context.newPage();
				/** @type {Finding[]} */
				const local = [];
				/** @param {string} rule @param {string} text */
				const runtime = (rule, text) => {
					if (ignoreErrors.some((re) => re.test(text))) return;
					const short = text.replace(/\s+/g, ' ').slice(0, 160);
					if (local.some((f) => f.rule === rule && f.message === short)) return;
					const stable = short.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id').replace(/\d+/g, 'N');
					local.push({ rule, key: `${rule}|${stable.slice(0, 80)}`, message: short, page: spec.name, viewport: viewportName });
				};
				page.on('pageerror', (/** @type {Error} */ e) => runtime('page-error', e.message));
				page.on('console', (/** @type {any} */ m) => {
					if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) runtime('page-error', m.text());
				});
				page.on('response', (/** @type {any} */ r) => {
					if (r.status() < 400) return;
					const url = new URL(r.url());
					if (url.origin !== origin && r.request().resourceType() !== 'image') return;
					runtime('request-failed', `${r.status()} ${r.request().method()} ${url.origin === origin ? url.pathname : r.url()}`);
				});
				try {
					await page.goto(base + spec.path, { waitUntil: 'load', timeout: 30_000 });
					if (spec.steps) await spec.steps(page);
					await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
					await page.evaluate(() => document.fonts.ready);
					await page
						.waitForFunction((/** @type {string} */ sel) => ![...document.querySelectorAll(sel)].some((el) => el.checkVisibility()), BUSY, { timeout: config.settle ?? 5_000 })
						.catch(() => {});
					await page.waitForTimeout(300);
					const rest = await page.evaluate(auditFloor, { ...auditOptions, pass: 'rest' });
					for (const f of rest) local.push({ ...f, page: spec.name, viewport: viewportName });
					for (const s of await page.evaluate(listShowcases, auditOptions)) showcases.push({ ...s, page: spec.name, viewport: viewportName });
					if (options.snapshots) {
						const snap = join(options.out, 'snap', `${spec.name}-${viewportName}.html`);
						mkdirSync(dirname(snap), { recursive: true });
						writeFileSync(snap, await page.evaluate(snapshot));
					}
					const file = join(options.out, 'shots', `${spec.name}-${viewportName}.png`);
					await screenshot(page, local, file);
					shots.push(file);
					await page.evaluate(() => {
						const scrollers = [document.scrollingElement, ...document.querySelectorAll('*')].filter(
							(el) => el && el.scrollHeight > el.clientHeight + 1 && (el === document.scrollingElement || /auto|scroll/.test(getComputedStyle(el).overflowY))
						);
						for (const el of scrollers) if (el) el.scrollTop = el.scrollHeight;
					});
					await page.waitForTimeout(200);
					const end = await page.evaluate(auditFloor, { ...auditOptions, pass: 'end' });
					for (const f of end) local.push({ ...f, page: spec.name, viewport: viewportName });
				} catch (e) {
					runtime('page-error', `could not open the page: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
				}
				findings.push(...local);
				options.log?.(`${spec.name} [${viewportName}] ${local.length ? `${local.length} finding${local.length === 1 ? '' : 's'}` : 'clean'}`);
				await context.close();
			}
		}));
	} finally {
		await browser.close();
	}
	const order = new Map(config.pages.map((p, i) => [p.name, i]));
	findings.sort(
		(a, b) => (order.get(a.page) ?? 0) - (order.get(b.page) ?? 0) || a.viewport.localeCompare(b.viewport) * -1
	);
	const full = !options.pages?.length && !options.viewports?.length;
	showcases.sort((a, b) => (order.get(a.page) ?? 0) - (order.get(b.page) ?? 0) || a.viewport.localeCompare(b.viewport) || a.region.localeCompare(b.region));
	return { findings, shots, showcases, full, pages: pages.length, viewports: viewports.map((v) => v.name) };
}
