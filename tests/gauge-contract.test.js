import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [component, index] = await Promise.all([
	readFile(new URL('../src/lib/components/atoms/Gauge.svelte', import.meta.url), 'utf8'),
	readFile(new URL('../src/lib/index.ts', import.meta.url), 'utf8')
]);

test('Gauge is exported with its tone type', () => {
	assert.match(index, /default as Gauge, type GaugeTone/);
});

test('props: value, variant, segments, tone thresholds, label, polymorphic as, corner', () => {
	assert.match(component, /value: number/);
	assert.match(component, /variant\?: 'continuous' \| 'segments'/);
	assert.match(component, /variant = 'continuous'/);
	assert.match(component, /segments\?: number/);
	assert.match(component, /segments = 3/);
	assert.match(component, /tone\?: GaugeTone/);
	assert.match(component, /warnAt = 70/);
	assert.match(component, /dangerAt = 90/);
	assert.match(component, /as\?: 'div' \| 'a' \| 'button'/);
	assert.match(component, /href\?: string/);
	assert.match(component, /corner\?: Snippet/);
	assert.match(component, /class\?: string/);
	assert.match(component, /style\?: string/);
	assert.match(component, /Omit<HTMLAttributes<HTMLElement>, keyof Own> & Own/);
	assert.match(component, /\.\.\.rest/);
	assert.match(component, /{\.\.\.rest}/);
});

test('meter semantics with 0..100 range and a label', () => {
	assert.match(component, /const isMeter = \$derived\(as === 'div'\)/);
	assert.match(component, /role={isMeter \? 'meter' : undefined}/);
	assert.match(component, /aria-label={ariaLabel}/);
	assert.match(component, /aria-valuemin={isMeter \? 0 : undefined}/);
	assert.match(component, /aria-valuemax={isMeter \? 100 : undefined}/);
	assert.match(component, /aria-valuenow={isMeter \? pct : undefined}/);
	assert.match(component, /type={as === 'button' \? 'button' : undefined}/);
});

test('interactive gauges keep their native role and fold the value into the name', () => {
	assert.doesNotMatch(component, /role="meter"/);
	assert.match(
		component,
		/isMeter \? label : label \? `\$\{label\} \(\$\{Math\.round\(pct\)\}%\)` : `\$\{Math\.round\(pct\)\}%`/
	);
});

test('continuous variant fills upward by scaling from the bottom', () => {
	assert.match(component, /<span class="fill" style:scale="1 {pct \/ 100}"><\/span>/);
	assert.match(component, /\.fill\s*{[^}]*transform-origin: bottom;[^}]*scale: 1 0;/);
});

test('segments variant stacks bars lit bottom-up', () => {
	assert.match(component, /{#each { length: segmentCount } as _, i \(i\)}/);
	assert.match(component, /class:lit={i < lit}/);
	assert.match(component, /\.segments\s*{[^}]*flex-direction: column-reverse;/);
	assert.match(component, /Math\.min\(segments, Math\.floor\(\(v \/ 100\) \* segments\)\)/);
});

test('threshold tones resolve to semantic tokens, explicit tone wins', () => {
	assert.match(component, /if \(v >= dangerAt\) return 'danger';/);
	assert.match(component, /if \(v >= warnAt\) return 'warn';/);
	assert.match(component, /tone \?\? gaugeTone\(pct, warnAt, dangerAt\)/);
	for (const tone of ['ok', 'warn', 'danger']) {
		assert.ok(component.includes(`.tone-${tone} .fill,\n\t.tone-${tone} .segment.lit {\n\t\tbackground: var(--${tone});`), tone);
		assert.ok(component.includes(`.interactive.tone-${tone}:hover {\n\t\t\tborder-color: var(--${tone});`), tone);
	}
});

test('corner slot sits at the lower right', () => {
	assert.match(component, /{#if corner}\s*<span class="corner">{@render corner\(\)}<\/span>/);
	assert.match(component, /\.corner\s*{[^}]*right: -0\.35em;[^}]*bottom: -0\.35em;/);
});

test('sized inline over 14x20 defaults, tokens only, no :global', () => {
	assert.match(component, /\.gauge\s*{[^}]*width: 0\.875rem;\s*height: 1\.25rem;/);
	assert.match(component, /\(width \? `width: \${width};` : ''\) \+ \(height \? `height: \${height};` : ''\)/);
	assert.match(component, /style={inline \+ style \|\| undefined}/);
	assert.doesNotMatch(component, /--(gauge|p)\b/);
	assert.doesNotMatch(component, /:global/);
	assert.doesNotMatch(component, /#[0-9a-f]{3,8}\b/i);
});

/** @param {string} name */
function extract(name) {
	const m = component.match(new RegExp(`export function ${name}\\([^)]*\\)[^{]*{[^]*?\\n\\t}`));
	assert.ok(m, `${name} helper present`);
	return m[0]
		.replace(/: (number|GaugeTone)\b/g, '')
		.replace(/export /, '');
}

const helpers = new Function(`${extract('clampPct')}\n${extract('gaugeTone')}\n${extract('litSegments')}\nreturn { clampPct, gaugeTone, litSegments };`)();

test('gaugeTone thresholds', () => {
	assert.equal(helpers.gaugeTone(0), 'ok');
	assert.equal(helpers.gaugeTone(69.9), 'ok');
	assert.equal(helpers.gaugeTone(70), 'warn');
	assert.equal(helpers.gaugeTone(89.9), 'warn');
	assert.equal(helpers.gaugeTone(90), 'danger');
	assert.equal(helpers.gaugeTone(150), 'danger');
	assert.equal(helpers.gaugeTone(50, 40, 60), 'warn');
	assert.equal(helpers.gaugeTone(Number.NaN), 'ok');
});

test('litSegments lights 1 at >=1/3, 2 at >=2/3, 3 at 100', () => {
	assert.equal(helpers.litSegments(0), 0);
	assert.equal(helpers.litSegments(33), 0);
	assert.equal(helpers.litSegments(34), 1);
	assert.equal(helpers.litSegments(66), 1);
	assert.equal(helpers.litSegments(67), 2);
	assert.equal(helpers.litSegments(99), 2);
	assert.equal(helpers.litSegments(100), 3);
	assert.equal(helpers.litSegments(50, 4), 2);
	assert.equal(helpers.litSegments(100, 5), 5);
	assert.equal(helpers.litSegments(50, 0), 0);
});

test('an interactive gauge is a 24px target without growing into its neighbours', () => {
	assert.match(component, /\.interactive::before \{\s*content: '';\s*position: absolute;\s*inset: min\(0px, calc\(\(100% - var\(--box-xs\)\) \/ 2\)\);/);
	assert.match(component, /\.gauge \{[^}]*position: relative;/);
});
