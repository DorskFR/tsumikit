import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const icon = await readFile(
	new URL('../src/lib/components/atoms/Icon.svelte', import.meta.url),
	'utf8'
);

test('media / library glyphs are registered', () => {
	for (const name of ['music', 'tv', 'film', 'book', 'calendar', 'unlink', 'warning']) {
		assert.match(icon, new RegExp(`^\\t\\t'?${name}'?: '<`, 'm'), `missing glyph ${name}`);
	}
	assert.match(icon, /book: '<path d="M4 19\.5v-15A2\.5 2\.5 0 0 1 6\.5 2H19/);
});

test('alert aliases warning instead of duplicating its path data', () => {
	assert.match(icon, /const ICONS = { \.\.\.GLYPHS, alert: GLYPHS\.warning } as const;/);
	assert.match(icon, /export type IconName = keyof typeof ICONS;/);
	assert.equal((icon.match(/m21\.73 18-8-14a2 2 0 0 0-3\.48 0/g) ?? []).length, 1);
});

test('VCS glyphs: pull-request, git-branch, git-commit, git-merge', () => {
	for (const name of ['pull-request', 'git-branch', 'git-commit', 'git-merge']) {
		assert.match(icon, new RegExp(`'${name}': '<`));
	}
});

test('recycle and flame glyphs are registered', () => {
	for (const name of ['recycle', 'flame']) {
		assert.match(icon, new RegExp(`^\\t\\t${name}: '<path d="`, 'm'), `missing glyph ${name}`);
	}
	assert.equal((icon.match(/^\t\trecycle: '(.*)',$/m)?.[1].match(/<path /g) ?? []).length, 6);
});

test('quote and reply glyphs are registered (TSU-173)', () => {
	for (const name of ['quote', 'reply']) {
		assert.match(icon, new RegExp(`^\\t\\t${name}: '<path d="`, 'm'), `missing glyph ${name}`);
	}
	assert.equal((icon.match(/^\t\treply: '(.*)',$/m)?.[1].match(/<path /g) ?? []).length, 1);
	assert.equal((icon.match(/^\t\tquote: '(.*)',$/m)?.[1].match(/<path /g) ?? []).length, 2);
	// Both take their paint from the svg, so `filled` decides: `reply` is filled by default, as mail apps draw it.
	assert.doesNotMatch(icon, /^\t\t(quote|reply): '<path[^']*fill="currentColor"/m);
	assert.match(icon, /const FILLED = new Set<IconName>\(\['stop', 'star', 'live', 'reply'\]\)/);
});

test('map and video glyphs are registered, stroked', () => {
	for (const name of ['map', 'video']) {
		assert.match(icon, new RegExp(`^\\t\\t${name}: '<`, 'm'), `missing glyph ${name}`);
		assert.doesNotMatch(icon, new RegExp(`^\\t\\t${name}: '[^']*fill=`, 'm'));
	}
	assert.equal((icon.match(/^\t\tmap: '(.*)',$/m)?.[1].match(/<path /g) ?? []).length, 3);
	assert.match(icon, /^\t\tvideo: '<path [^']*<rect x="2" y="6" width="14" height="12" rx="2" \/>',$/m);
});

test('volume glyphs: volume, volume-low, volume-high, volume-mute, volume-off, stroked', () => {
	for (const name of ['volume-low', 'volume-high', 'volume-mute', 'volume-off']) {
		assert.match(icon, new RegExp(`^\\t\\t'${name}': '<path d="`, 'm'), `missing glyph ${name}`);
		assert.doesNotMatch(icon, new RegExp(`^\\t\\t'${name}': '[^']*fill=`, 'm'));
	}
	assert.match(icon, /^\t\tvolume: '<path d="M11 4\.702a/m);
	const paths = (/** @type {string} */ name) =>
		(icon.match(new RegExp(`^\\t\\t'${name}': '(.*)',$`, 'm'))?.[1].match(/<path /g) ?? []).length;
	assert.equal(paths('volume-low'), 2);
	assert.equal(paths('volume-high'), 3);
	assert.equal(paths('volume-mute'), 3);
	assert.equal(paths('volume-off'), 5);
});

test('mic and mic-off glyphs are registered', () => {
	assert.match(icon, /^\t\tmic: '<path d="M12 19v3" \/>.*<rect x="9" y="2" width="6" height="13" rx="3" \/>',$/m);
	assert.match(icon, /^\t\t'mic-off': '<path d="M12 19v3" \/>.*<path d="m2 2 20 20" \/>/m);
});

test('audio-lines glyph: six stroked vertical bars on the 24 grid', () => {
	const body = icon.match(/^\t\t'audio-lines': '(.*)',$/m)?.[1] ?? '';
	const bars = [...body.matchAll(/<path d="M(\d+) (\d+)v(\d+)" \/>/g)].map((m) => m.slice(1).map(Number));
	assert.equal(bars.length, 6);
	assert.deepEqual(bars.map(([x]) => x), [2, 6, 10, 14, 18, 22]);
	for (const [, y, h] of bars) assert.ok(y >= 2 && y + h <= 22, 'bar inside the 24 grid');
	assert.ok(new Set(bars.map(([, , h]) => h)).size > 2, 'bars vary in height');
	assert.doesNotMatch(body, /fill=/);
});
