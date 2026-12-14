import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { hasDecl, normalize } from './helpers.mjs';

const read = (/** @type {string} */ p) => readFile(new URL(`../src/lib/${p}`, import.meta.url), 'utf8');
const [tokens, reset, button, popover, fileButton, resizablePanel] = await Promise.all([
	read('styles/tokens.css'),
	read('styles/reset.css'),
	read('components/atoms/Button.svelte'),
	read('components/molecules/Popover.svelte'),
	read('components/molecules/FileButton.svelte'),
	read('components/layouts/ResizablePanel.svelte')
]);

const touchTarget = Number(tokens.match(/--touch-target:\s*(\d+)px/)?.[1]);
const edge = Number(tokens.match(/--edge-width:\s*(\d+)px/)?.[1]);

function slab(/** @type {string} */ src) {
	const body = src.match(/::after\s*{([^}]*--touch-target[^}]*)}/)?.[1];
	assert.ok(body, 'no coarse-pointer hit slab found');
	return Object.fromEntries(
		body
			.split(';')
			.map((/** @type {string} */ d) => d.trim())
			.filter(Boolean)
			.map((/** @type {string} */ d) => {
				const i = d.indexOf(':');
				return [d.slice(0, i).trim(), normalize(d.slice(i + 1)).trim()];
			})
	);
}

/** @param {string} body @returns {string[]} */
function args(body) {
	const out = [];
	let depth = 0;
	let cur = '';
	for (const ch of body) {
		if (ch === '(') depth++;
		if (ch === ')') depth--;
		if (ch === ',' && depth === 0) {
			out.push(cur);
			cur = '';
		} else cur += ch;
	}
	out.push(cur);
	return out.map((a) => a.trim());
}

/** @param {string} expr @returns {number} */
function evaluate(expr) {
	const fn = expr.match(/^(min|max)\((.*)\)$/s);
	if (fn) return Math[/** @type {'min' | 'max'} */ (fn[1])](...args(fn[2]).map(evaluate));
	const calc = expr.match(/^calc\((.*)\)$/s);
	const body = (calc ? calc[1] : expr).trim();
	const term = body.match(/^\(?\s*(-?[\d.]+)px(?:\s*([-+*])\s*(-?[\d.]+)(?:px)?)?\s*\)?(?:\s*\/\s*(-?[\d.]+))?$/);
	assert.ok(term, `cannot evaluate inset term: ${expr}`);
	const [, a, op, b, divisor] = term;
	const sum = op === '*' ? Number(a) * Number(b) : Number(a) + (b === undefined ? 0 : (op === '-' ? -1 : 1) * Number(b));
	return divisor === undefined ? sum : sum / Number(divisor);
}

function inset(/** @type {string} */ expr, /** @type {number} */ boxPx) {
	const resolved = expr
		.replaceAll('100%', `${boxPx}px`)
		.replaceAll('var(--touch-target)', `${touchTarget}px`)
		.replaceAll('calc(-1 * var(--sp-1))', '-4px')
		.replaceAll('calc(var(--sp-3) / -2 - var(--edge-width))', `${-6 - edge}px`)
		.replaceAll('calc(var(--sp-3) / -2)', '-6px');
	return evaluate(resolved);
}

const slabs = Object.entries({
	Button: button,
	Popover: popover,
	FileButton: fileButton
});

for (const [name, src] of slabs) {
	test(`${name}: the coarse hit slab adds no inline-end overflow`, () => {
		const decls = slab(src);
		assert.equal(decls.inset, undefined, 'a shorthand `inset` grows the slab past the inline end');
		assert.equal(decls['inset-inline-end'], '0');
		assert.ok(decls['inset-inline-start'], 'the slab must size its inline start explicitly');
		assert.ok(decls['inset-block'], 'the slab must size its block axis explicitly');
	});

	test(`${name}: the coarse hit slab is the centred target minus its inline-end half, capped short of its neighbours`, () => {
		const decls = slab(src);
		for (const box of [20, 24, 32, 44, 56]) {
			const start = inset(decls['inset-inline-start'], box);
			assert.ok(start <= 0, `inline-start inset must never be positive (box ${box}px)`);
			assert.equal(start, Math.max(Math.min(0, (box - touchTarget) / 2), -4), `inline-start reach stops at the 4px gap (box ${box}px)`);

			// The slab insets from the padding box, inside the control's border.
			const padding = box - 2 * edge;
			const blockStart = inset(decls['inset-block'], padding);
			assert.ok(blockStart <= 0, `block inset must never be positive (box ${box}px)`);
			assert.equal(blockStart, Math.max(Math.min(0, (padding - touchTarget) / 2), -6 - edge), `block reach (box ${box}px)`);
			assert.ok(-blockStart - edge <= 6, `block reach past the border stops at half a 12px row gap (box ${box}px)`);
			if (box >= 32 && box <= touchTarget) assert.equal(padding - 2 * blockStart, touchTarget, `hit height at box ${box}px`);
		}
	});

	test(`${name}: in a row of slabbed buttons, each visual centre hits its own button`, () => {
		const decls = slab(src);
		for (const box of [24, 28, 32, 36, 44]) {
			const reach = -inset(decls['inset-inline-start'], box);
			for (const gap of [0, 2, 4, 8]) {
				// Later siblings paint, and so hit-test, on top: own box, then its slab.
				const layers = [0, 1, 2].flatMap((i) => {
					const x = i * (box + gap);
					return [
						{ i, from: x, to: x + box },
						{ i, from: x - reach, to: x + box }
					];
				});
				for (const i of [0, 1, 2]) {
					const centre = i * (box + gap) + box / 2;
					const hit = layers.findLast((l) => l.from <= centre && centre <= l.to);
					assert.equal(hit?.i, i, `centre of button ${i} (box ${box}px, gap ${gap}px)`);
				}
			}
		}
	});
}

test('custom scrollbars are scoped to fine pointers so touch keeps overlay bars', () => {
	const scoped = reset.match(/@media \(hover: hover\) and \(pointer: fine\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
	assert.match(scoped, /::-webkit-scrollbar\s*\{/);
	assert.match(scoped, /::-webkit-scrollbar-thumb\s*\{/);
	const unscoped = reset.replace(/@media \(hover: hover\) and \(pointer: fine\) \{[\s\S]*?\n\}/g, '');
	assert.doesNotMatch(unscoped, /::-webkit-scrollbar/);
});

test('ResizablePanel content scrolls vertically only', () => {
	assert.ok(hasDecl(resizablePanel, '.panel-content', 'overflow-y', 'auto'));
	assert.ok(hasDecl(resizablePanel, '.panel-content', 'overflow-x', 'hidden'));
	assert.equal(hasDecl(resizablePanel, '.panel-content', 'overflow'), false);
});
