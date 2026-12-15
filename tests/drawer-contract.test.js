import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(
	new URL('../src/lib/components/molecules/Drawer.svelte', import.meta.url),
	'utf8'
);
const wide = source.slice(source.indexOf('@media (min-width: 48rem) {'));
const narrow = source.slice(source.indexOf('<style>'), source.indexOf('@media (min-width: 48rem) {'));

test('Drawer is a native <dialog> that follows a bound `open` and closes on Escape, scrim click and the close button', () => {
	assert.match(source, /<dialog\s+bind:this={dialogEl}\s+data-tsu="Drawer"/);
	assert.match(source, /open = \$bindable\(\)/);
	assert.match(source, /const controlled = \$derived\(open !== undefined\);/);
	assert.match(source, /if \(open && !dialogEl\.open\) {\s*showModalUnscrolled\(dialogEl\);/);
	assert.match(source, /} else if \(!open && dialogEl\.open\) dialogEl\.close\(\);/);
	assert.match(source, /function requestClose\(\) {\s*if \(controlled\) open = false;\s*else {\s*dismissed = true;\s*playSound\('close', sound\);\s*}\s*onclose\?\.\(\);/s);
	assert.match(source, /function onDialogClose\(\) {\s*const forced = controlled \? open : !dismissed;\s*dismissed = false;\s*if \(controlled\) open = false;\s*if \(controlled \|\| forced\) playSound\('close', sound\);\s*if \(forced\) onclose\?\.\(\);/s);
	assert.match(source, /onclose={onDialogClose}/);
	assert.match(source, /oncancel={\(e\) => {\s*e\.preventDefault\(\);\s*requestClose\(\);/s);
	assert.match(source, /pressOnBackdrop = e\.target === dialogEl;/);
	assert.match(source, /const outside = pressOnBackdrop && e\.target === dialogEl;\s*pressOnBackdrop = false;\s*if \(outside\) requestClose\(\);/s);
	assert.match(source, /onpointerdown={onDialogPointerDown}\s*onclick={onDialogClick}/);
	assert.match(source, /<IconButton icon="x" label={closeLabel} onclick={requestClose} \/>/);
	assert.match(source, /closeLabel = kitLabel\('closePanel'\)/);
});

test('Drawer contains scroll with CSS instead of locking body overflow', () => {
	assert.doesNotMatch(source, /\.style\.overflow/);
	assert.match(source, /\n\t\.drawer\s*{[^}]*overflow: hidden;\s*overscroll-behavior: contain;/s);
	assert.match(source, /\.drawer::backdrop\s*{\s*overflow: hidden;\s*overscroll-behavior: contain;/s);
	assert.match(source, /\.panel-body\s*{[^}]*overflow-y: auto;\s*overscroll-behavior: contain;/s);
});

test('Drawer sides, width clamp and full-screen narrow layout', () => {
	assert.match(source, /side = 'right'/);
	assert.match(source, /side\?: 'left' \| 'right' \| 'bottom';/);
	assert.match(source, /width = '620px'/);
	assert.match(source, /style:width={side === 'bottom' \? undefined : `min\(\${width}, 100%\)`}/);
	assert.match(
		source,
		/@media \(max-width: 47\.999rem\)\s*{\s*\.panel\s*{\s*width: 100% !important;\s*grid-template-columns: minmax\(0, 1fr\) !important;/
	);
	assert.doesNotMatch(source, /--drawer-/);
	assert.match(source, /\.drawer\[data-side='left'\]\s*{\s*justify-content: flex-start;/s);
	assert.match(source, /\.drawer\s*{[^}]*position: fixed;[^}]*inset: 0;/s);
	assert.match(narrow, /\.panel\s*{[^}]*width: 100%;[^}]*height: 100%;[^}]*background: var\(--overlay-fill\);/s);
	assert.doesNotMatch(narrow, /100dvh|100vw/);
	assert.match(wide, /\.panel\s*{[^}]*border-left: var\(--edge-width\) solid var\(--border-strong\);/s);
	assert.match(wide, /\.drawer\[data-side='left'\] \.panel\s*{[^}]*border-right: var\(--edge-width\) solid var\(--border-strong\);/s);
	assert.match(
		source,
		/@starting-style\s*{\s*\.drawer\[open\] \.panel\s*{\s*translate: 100% 0;\s*}\s*\.drawer\[open\]\[data-side='left'\] \.panel\s*{\s*translate: -100% 0;\s*}\s*\.drawer\[open\]\[data-side='bottom'\] \.panel\s*{\s*translate: 0 100%;/s
	);
	assert.match(source, /\.drawer\[data-side='left'\] \.panel\s*{\s*translate: -100% 0;/);
	assert.match(source, /\.drawer\[data-side='bottom'\] \.panel\s*{\s*translate: 0 100%;[^}]*max-height: 85dvh;/s);
	assert.doesNotMatch(source, /prefers-reduced-motion|@keyframes/);
});

test('Drawer header, nav column and sticky footer slots', () => {
	assert.match(source, /header\?: Snippet;/);
	assert.match(source, /nav\?: Snippet;/);
	assert.match(source, /navMobile\?: Snippet;/);
	assert.match(source, /footer\?: Snippet;/);
	assert.match(source, /{#if header}\s*{@render header\(\)}\s*{:else}\s*<div class="panel-head">/s);
	assert.match(source, /<span id={titleId} class="panel-title truncate">{title}<\/span>/);
	assert.match(source, /{#if page}<span class="panel-page truncate">{page}<\/span>{\/if}/);
	assert.match(source, /<nav class="panel-nav" class:has-mobile={Boolean\(navMobile\)}>{@render nav\(\)}<\/nav>/);
	assert.match(source, /<nav class="panel-nav-mobile">{@render navMobile\(\)}<\/nav>/);
	assert.match(source, /<div class="panel-foot">{@render footer\(\)}<\/div>/);
	assert.match(source, /navWidth = '150px'/);
	assert.match(source, /style:grid-template-columns={nav \? `\${navWidth} minmax\(0, 1fr\)` : undefined}/);
	assert.match(wide, /\.panel\.has-nav\s*{[^}]*'nav body'/s);
	assert.match(wide, /\.panel-nav-mobile\s*{\s*display: none;/s);
	assert.match(narrow, /\.panel-nav\.has-mobile\s*{\s*display: none;/s);
	assert.match(source, /\.panel-body\s*{[^}]*overflow-y: auto;/s);
	assert.match(source, /\.panel-foot\s*{[^}]*grid-area: foot;[^}]*justify-content: flex-end;/s);
});

test('Drawer stays hidden while closed despite its own display rule', () => {
	assert.match(source, /\.drawer:not\(\[open\]\)\s*{\s*display: none;/s);
});

test('Drawer flush drops the body padding', () => {
	assert.match(source, /flush = false,/);
	assert.match(source, /flush\?: boolean;/);
	assert.match(source, /<div class="panel-body" class:flush>/);
	assert.match(source, /\.panel-body\s*{[^}]*padding: var\(--sp-4\);/s);
	assert.match(source, /\.panel-body\.flush\s*{\s*padding: 0;\s*}/);
});
