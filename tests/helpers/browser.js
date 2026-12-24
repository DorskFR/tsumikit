import { after } from 'node:test';

const PLAYWRIGHT = 'playwright';

/** One Chromium for the whole test file; null, and the tests skip, where Playwright cannot launch it. @type {any} */
export let browser = null;
try {
	browser = await (await import(PLAYWRIGHT)).chromium.launch();
} catch {}
after(() => browser?.close());

export const skip = browser ? false : 'playwright chromium cannot launch';

/** Pages of one test: each has its own browser context, and `close` closes them all. */
export function openPages() {
	/** @type {any[]} */
	const contexts = [];
	/** @param {Record<string, unknown>} [options] @returns {Promise<any>} */
	const newContext = async (options) => {
		const context = await browser.newContext(options);
		contexts.push(context);
		return context;
	};
	return {
		newContext,
		/** @param {Record<string, unknown>} [options] @returns {Promise<any>} */
		newPage: async (options) => (await newContext(options)).newPage(),
		close: () => Promise.all(contexts.map((context) => context.close()))
	};
}
