import { createRequire, register } from 'node:module';

register('./ts-resolve.mjs', import.meta.url);

// Node runs the kit's `.svelte.ts` modules uncompiled.
/** @type {any} */ (globalThis).$state ??= (/** @type {unknown} */ value) => value;

const require = createRequire(import.meta.url);
require('jsdom');
const Element = require('jsdom/lib/generated/idl/Element.js');
const install = Element.install;
Element.install = (/** @type {any} */ globalObject, /** @type {any} */ globalNames) => {
	install(globalObject, globalNames);
	globalObject.Element.prototype.scrollIntoView ??= function scrollIntoView() {};
};
