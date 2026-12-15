import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [raw, index] = await Promise.all([
	readFile(new URL('../src/lib/components/organisms/DataTable.svelte', import.meta.url), 'utf8'),
	readFile(new URL('../src/lib/index.ts', import.meta.url), 'utf8')
]);
/** The stacked-card rules the component applies under its container query, scoped back to [data-stacked]. */
const stackRules = (/** @type {string} */ src) => (src.match(/const STACK_CSS = `([^`]*)`;/)?.[1] ?? '').replaceAll('&', '[data-stacked]');
const component = `${raw}\n${stackRules(raw)}`;

test('DataTable and its Column type stay exported', () => {
	assert.match(index, /type Column,\s+default as DataTable,\s+type RowAction,\s+type RowTone/);
	assert.match(component, /export interface Column<T> {/);
	assert.match(component, /export type RowTone = 'neutral' \| 'ok' \| 'warn' \| 'danger' \| 'info'/);
});

test('existing props keep their defaults', () => {
	assert.match(component, /cellSnippets = {}/);
	assert.match(component, /empty = kitLabel\('noData'\)/);
	assert.match(component, /stickyHeader = false/);
	assert.match(component, /layout = 'auto'/);
	assert.match(component, /hideHeader = false/);
	assert.match(component, /size = 'md'/);
	assert.match(component, /loading = false/);
	assert.match(component, /\.dt\.sticky th\s*{\s*position: sticky;\s*top: 0;/);
});

test('layout prop drives table-layout', () => {
	assert.match(component, /layout\?: 'auto' \| 'fixed'/);
	assert.match(component, /class:fixed={layout === 'fixed'}/);
	assert.match(component, /\.dt\.fixed\s*{\s*table-layout: fixed;/);
});

test('hideHeader keeps the thead in the DOM and clips it instead of removing it', () => {
	assert.match(component, /class:head-hidden={hideHeader}/);
	assert.match(component, /<thead data-part="head">/);
	assert.doesNotMatch(component, /{#if !hideHeader}\s*<thead/);
	assert.match(component, /\.dt\.head-hidden th\s*{[^}]*clip-path: inset\(50%\);/);
	assert.doesNotMatch(component, /\.dt\.head-hidden[^{]*{[^}]*display: none/);
});

test('Column gains truncate, nowrap and hideBelow', () => {
	assert.match(component, /truncate\?: boolean/);
	assert.match(component, /nowrap\?: boolean/);
	assert.match(component, /hideBelow\?: 'sm' \| 'md' \| 'lg'/);
	assert.match(component, /class:truncate={col\.truncate}/);
	assert.match(component, /class:nowrap={col\.nowrap}/);
	assert.match(
		component,
		/td\.truncate\s*{\s*white-space: nowrap;\s*overflow: hidden;\s*text-overflow: ellipsis;\s*max-width: 0;/
	);
});

test('hideBelow uses container queries against the table box, on both th and td', () => {
	assert.match(component, /\.dt-scroll\s*{[^}]*container-type: inline-size;/);
	assert.match(component, /<th[^>]*data-hide-below={col\.hideBelow}/);
	assert.match(component, /<td[^>]*data-hide-below={col\.hideBelow}/);
	assert.match(component, /@container \(max-width: 30rem\)\s*{\s*\[data-hide-below='sm'\]\s*{\s*display: none;/);
	assert.match(component, /@container \(max-width: 48rem\)\s*{\s*\[data-hide-below='md'\]/);
	assert.match(component, /@container \(max-width: 64rem\)\s*{\s*\[data-hide-below='lg'\]/);
});

test('rowTone renders data-tone + accent bar; rowClass is the escape hatch', () => {
	assert.match(component, /rowTone\?: \(row: T\) => RowTone \| undefined/);
	assert.match(component, /rowClass\?: \(row: T\) => string \| undefined/);
	assert.match(component, /{@const tone = rowTone\?\.\(row\)}/);
	assert.match(component, /data-tone={tone}/);
	assert.match(component, /class={rowClass\?\.\(row\)}/);
	for (const tone of ['ok', 'warn', 'danger', 'info']) {
		assert.match(
			component,
			new RegExp(`\\ttr\\[data-tone='${tone}'\\] td:first-child\\s*{\\s*background-image: linear-gradient\\(var\\(--${tone}\\), var\\(--${tone}\\)\\);`)
		);
		assert.match(
			component,
			new RegExp(`\\[data-stacked\\] tr\\[data-tone='${tone}'\\]\\s*{\\s*background-image: linear-gradient\\(var\\(--${tone}\\), var\\(--${tone}\\)\\);`)
		);
	}
	assert.match(component, /tr\.toned td:first-child\s*{\s*background-size: 3px 100%;/);
	assert.match(component, /\[data-stacked\] tr\.toned\s*{\s*background-size: 3px 100%;/);
	assert.match(component, /\[data-stacked\] tr\.toned td:first-child\s*{\s*background-image: none;/);
	assert.doesNotMatch(component, /box-shadow: inset 3px/, 'a stripe, not an off-scale shadow');
	assert.doesNotMatch(component, /--dt-tone/);
});

test('rowActions is a trailing cell with a labelled header, hover-revealed, visible on touch', () => {
	assert.match(component, /rowActions\?: Snippet<\[T\]>/);
	assert.match(component, /rowActionsLabel = kitLabel\('actions'\)/);
	assert.match(component, /<th scope="col" class="dt-actions-head" style:top={headTop} style:width={actionsWidth}><span class="sr-only">{rowActionsLabel}<\/span><\/th>/);
	assert.match(component, /<td data-part="actions" class="dt-actions" style:width={actionsWidth}>\s*<span class="dt-actions-inner" use:measureActions>\s*{#if rowActions}{@render rowActions\(row\)}{\/if}/);
	assert.match(component, /const hasActions = \$derived\(!!rowActions \|\| !!actions\);/);
	assert.match(component, /const colCount = \$derived\(columns\.length \+ \(hasActions \? 1 : 0\) \+ \(showSelect \? 1 : 0\)\)/);
	assert.match(component, /colspan={colCount}/);
	assert.match(component, /\.dt-actions\s*{\s*opacity: 0;/);
	assert.match(component, /tr:focus-within \.dt-actions\s*{\s*opacity: 1;/);
	assert.match(component, /@media \(hover: hover\) and \(pointer: fine\)\s*{[^@]*tr:hover \.dt-actions\s*{\s*opacity: 1;/s);
	assert.match(component, /@media \(pointer: coarse\)\s*{\s*\.dt-actions\s*{\s*opacity: 1;/);
});

test('stickyOffset sets the sticky header cells\' inline top', () => {
	assert.match(component, /stickyOffset\?: string/);
	assert.match(component, /const headTop = \$derived\(stickyHeader \? stickyOffset : undefined\);/);
	assert.equal(component.match(/style:top={headTop}/g)?.length, 3);
	assert.match(component, /\.dt\.sticky th\s*{\s*position: sticky;\s*top: 0;/);
});

test('size="sm" tightens type and padding', () => {
	assert.match(component, /size\?: 'sm' \| 'md'/);
	assert.match(component, /class:sm={size === 'sm'}/);
	assert.match(component, /\.dt\.sm\s*{\s*font-size: var\(--fs-xs\);/);
	assert.match(component, /\.dt\.sm th,\s*\.dt\.sm td\s*{\s*padding: var\(--sp-1\) var\(--sp-2\);/);
});

test('stable data-part hooks on head, row and cell', () => {
	assert.match(component, /data-tsu="DataTable"/);
	assert.match(component, /<thead data-part="head">/);
	assert.match(component, /<tr\s+data-part="row"/);
	assert.match(component, /<td\s+data-part="cell"/);
});

test('empty accepts a string or a snippet; loading and onloadmore render rows/footer', () => {
	assert.match(component, /empty\?: string \| Snippet/);
	assert.match(component, /{#if typeof empty === 'string'}\s*{empty}\s*{:else}\s*{@render empty\(\)}/);
	assert.match(component, /aria-busy={loading \|\| undefined}/);
	assert.match(component, /{#if sortedRows\.length === 0 && !loading}/);
	assert.match(component, /{#if loading}\s*{#each { length: skeletonRows } as _, r \(r\)}\s*{@render skeletonRow\(r\)}/);
	assert.match(component, /<tr data-part="skeleton">/);
	assert.doesNotMatch(component, /data-part="loading"/);
	assert.match(component, /onloadmore\?: \(\) => void/);
	assert.match(component, /{#if onloadmore && !loading}\s*<tfoot>/);
	assert.match(component, /<Button class="dt-more-btn" size="sm" variant="ghost" tone="accent" onclick={onloadmore}>{loadMoreLabel}<\/Button>/);
});

test('semantics kept: real table, th scope, keyboard-operable sort and rows', () => {
	assert.match(component, /<table\s/);
	assert.match(component, /<th\s+scope="col"/);
	assert.match(
		component,
		/<!-- tsumikit-lint-ignore no-raw-control -- [^>]+ -->\s*<button type="button" class="dt-sort" onclick={\(\) => toggleSort\(col\)}>/
	);
	assert.match(component, /aria-sort={col\.sortable/);
	assert.doesNotMatch(component, /role="grid"|'grid'/);
	assert.match(component, /tabindex={onrowclick \? \(rowKey\(row\) === tabKey \? 0 : -1\) : undefined}/);
	assert.doesNotMatch(component, /<tr[\s\S]*?role={onrowclick/);
	assert.match(component, /e\.key === 'Enter' \|\| e\.key === ' '/);
});

test('fixed layout gives the actions column a definite width so it never overflows the scroll wrapper', () => {
	assert.match(component, /\.dt\.fixed \.dt-actions-head,\s*\.dt\.fixed \.dt-actions\s*{\s*width: 3\.5rem;/s);
	assert.match(component, /<span class="dt-actions-inner" use:measureActions>\s*{#if rowActions}{@render rowActions\(row\)}{\/if}/);
	assert.match(
		component,
		/const actionsWidth = \$derived\(\s*layout === 'fixed' && actionsW \? `calc\(\${actionsW}px \+ 2 \* var\(--sp-3\)\)` : undefined\s*\);/
	);
	assert.equal(component.match(/style:width={actionsWidth}/g)?.length, 3);
});

test('sort header stays on one line; the inactive arrow is a muted tier, not a faded one', () => {
	const style = component.slice(component.indexOf('<style>'));
	const sort = style.match(/\n\t\.dt-sort\s*{([^}]*)}/)?.[1] ?? '';
	assert.match(sort, /white-space: nowrap;/);
	const arrow = style.match(/\n\t\.dt-arrow\s*{([^}]*)}/)?.[1] ?? '';
	assert.match(arrow, /color: var\(--text-faint\);/);
	assert.doesNotMatch(arrow, /opacity|font-size/);
	assert.match(style, /\.dt-arrow\.active\s*{\s*color: var\(--accent\);\s*}/);
});

test('selected rows use the accent tint token', () => {
	assert.match(component, /tr\[data-selected\]\s*{\s*background-color: var\(--accent-tint\);/);
});
