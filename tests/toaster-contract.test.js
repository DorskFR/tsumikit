import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [component, store, index] = await Promise.all([
	readFile(new URL('../src/lib/components/molecules/Toaster.svelte', import.meta.url), 'utf8'),
	readFile(new URL('../src/lib/stores/toast.svelte.ts', import.meta.url), 'utf8'),
	readFile(new URL('../src/lib/index.ts', import.meta.url), 'utf8')
]);

test('Toaster, store and types are exported from the package index', () => {
	assert.match(index, /export { default as Toaster } from '\.\/components\/molecules\/Toaster\.svelte';/);
	for (const name of ['Toast', 'ToastAction', 'ToastOptions', 'ToastTone', 'ToastToneInput']) {
		assert.match(index, new RegExp(`type ${name},`), `${name} exported`);
	}
	assert.match(index, /toasts,\s*UNDO_FAIL_MESSAGE,\s*type UndoOptions,\s*} from '\.\/stores\/toast\.svelte';/);
});

test('store: tones include info and warn, danger aliases error, action + pending on Toast', () => {
	assert.match(store, /export type ToastTone = 'neutral' \| 'ok' \| 'error' \| 'info' \| 'warn';/);
	assert.match(store, /export type ToastToneInput = ToastTone \| 'danger';/);
	assert.match(store, /opts\.tone === 'danger' \? 'error' : \(opts\.tone \?\? 'neutral'\)/);
	assert.match(store, /run: \(\) => void \| Promise<void>;/);
	assert.match(store, /action\?: ToastAction;\n\s+\/\*\*[^\n]*\*\/\n\s+pending: boolean;/);
});

test('store: show/ok/error/info signatures stay backward compatible', () => {
	assert.match(store, /show\(message: string, opts: ToastOptions = {}\): number/);
	assert.match(store, /ok\(message: string, duration\?: number, action\?: ToastAction\)/);
	assert.match(store, /error\(message: string, duration\?: number, action\?: ToastAction\)/);
	assert.match(store, /info\(message: string, duration\?: number, action\?: ToastAction\)/);
	assert.match(store, /export const TOAST_MS = 4000;/);
});

test('store: action toasts linger longer and act() dismisses once run settles', () => {
	assert.match(store, /export const ACTION_TOAST_MS = 7000;/);
	assert.match(store, /opts\.duration \?\? \(opts\.action \? ACTION_TOAST_MS : TOAST_MS\)/);
	assert.match(store, /async act\(id: number\)/);
	assert.match(store, /if \(!t\?\.action \|\| t\.pending \|\| t\.busy\) return;/);
	assert.match(store, /if \(t\.status\) return this\.#actInPlace\(t, t\.action\);/);
	assert.match(store, /await t\.action\.run\(\);[\s\S]*finally {\s*this\.dismiss\(id\);/);
});

test('renders the stack in a manual popover shown while toasts exist, guarded when unsupported', () => {
	assert.match(component, /popover="manual"/);
	assert.match(component, /typeof stack\.showPopover !== 'function'\) return;/);
	assert.match(component, /if \(!shown \|\| typeof stack\.hidePopover !== 'function'\) return;/);
	assert.match(component, /if \(!toasts\.items\.length\) {\s*hide\(stack\);\s*return;/);
	assert.match(component, /\.toaster:not\(:popover-open\)\s*{\s*display: none;/);
});

test('moves the stack into the topmost open modal dialog so it is neither covered nor inert', () => {
	assert.match(component, /querySelectorAll<HTMLDialogElement>\('dialog\[open\]'\)/);
	assert.match(component, /d\.matches\(':modal'\)/);
	assert.match(component, /const target = topModal\(\) \?\? home;\s*if \(stack\.parentNode !== target\) {\s*hide\(stack\);\s*target\.appendChild\(stack\);/s);
	assert.match(component, /observer\.observe\(document\.body, { attributes: true, attributeFilter: \['open'\], childList: true, subtree: true }\)/);
	assert.match(component, /<div class="toaster-host" bind:this={host}>\s*<section\s+class="toaster {klass}"/);
	assert.match(component, /\.toaster-host\s*{\s*display: contents;/);
});

test('live regions: polite for ok/info/warn/neutral, assertive alert for errors, a pair per lane; removals announced', () => {
	assert.match(component, /<div class="region" role="status" aria-live="polite">\s*{#each polite as t \(t\.id\)}/);
	assert.match(component, /<div class="region" role="alert" aria-live="assertive">\s*{#each assertive as t \(t\.id\)}/);
	assert.match(component, /<div class="region" role="status" aria-live="polite">\s*{#each politeTop as t \(t\.id\)}/);
	assert.match(component, /<div class="region" role="alert" aria-live="assertive">\s*{#each assertiveTop as t \(t\.id\)}/);
	assert.match(component, /const assertive = \$derived\(toasts\.items\.filter\(\(t\) => t\.tone === 'error' && !pinned\(t\)\)\)/);
	assert.doesNotMatch(component, /aria-relevant/);
});

test('dismiss affordance is named and decorative icons are hidden from the name', () => {
	assert.equal(component.match(/aria-label=\{kitLabel\('dismissNamed', t\.message\)\}/g)?.length, 1);
	assert.match(component, /<span aria-hidden="true" class="toast-icon"><Icon name="x" \/><\/span>/);
	assert.match(component, /<IconButton icon=\"x\" label=\{kitLabel\('dismiss'\)\} size=\{16\} inline onclick={\(\) => toasts\.dismiss\(t\.id\)} \/>/);
});

test('toast rows are raised Cards; action is a real ghost sm Button with loading', () => {
	assert.match(component, /<Card\s+as="div"\s+surface="raised"\s+border="solid"\s+class="toast"\s+{tone}/);
	assert.match(component, /<Card\s+as="button"\s+surface="raised"\s+border="solid"\s+class="toast"/);
	assert.match(component, /<Button size="sm" variant="ghost" loading={t\.pending \|\| t\.busy} onclick={\(\) => toasts\.act\(t\.id\)}>/);
	assert.doesNotMatch(component, /<button\s+type="button"\s+class="toast-text"/);
});

test('the stack caps at 28rem, no z-index needed in the top layer', () => {
	assert.match(component, /max-width: 28rem;/);
	assert.match(component, /\.toaster\s*{[^}]*position: fixed;/);
});
