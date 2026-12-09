import assert from 'node:assert/strict';
import test from 'node:test';
import { relativeTime, formatTimestamp } from '../src/lib/timestamp.ts';

const NOW = Date.UTC(2026, 0, 1, 12, 0, 0);
const S = 1000;
const M = 60 * S;
const H = 60 * M;
const D = 24 * H;

test('single-unit rounds to nearest instead of truncating', () => {
	assert.equal(relativeTime(NOW + D + 15 * H, NOW), 'in 2d');
	assert.equal(relativeTime(NOW - (H + 55 * M), NOW), '2h ago');
	assert.equal(relativeTime(NOW - (H + 20 * M), NOW), '1h ago');
});

test('rounding carries across unit boundaries', () => {
	assert.equal(relativeTime(NOW - (23 * H + 40 * M), NOW), '1d ago');
	assert.equal(relativeTime(NOW - (59 * M + 30 * S), NOW), '1h ago');
});

test('seconds bucket is unaffected', () => {
	assert.equal(relativeTime(NOW - 5 * S, NOW), '5s ago');
	assert.equal(relativeTime(NOW + 5 * S, NOW), 'in 5s');
});

test('precision renders two units and keeps the coarse unit exact', () => {
	assert.equal(relativeTime(NOW + D + 15 * H, NOW, true), 'in 1d 15h');
	assert.equal(relativeTime(NOW - (H + 55 * M), NOW, true), '1h 55m ago');
	assert.equal(relativeTime(NOW - (5 * M + 30 * S), NOW, true), '5m 30s ago');
});

test('precision drops a zero remainder', () => {
	assert.equal(relativeTime(NOW - 2 * D, NOW, true), '2d ago');
	assert.equal(relativeTime(NOW - 3 * H, NOW, true), '3h ago');
});

test('days run up to 29', () => {
	assert.equal(relativeTime(NOW - 29 * D, NOW), '29d ago');
	assert.equal(relativeTime(NOW - 29 * D, NOW, true), '29d ago');
});

test('30 days and past continue in months, never a locale date', () => {
	assert.equal(relativeTime(NOW - 30 * D, NOW), '1mo ago');
	assert.equal(relativeTime(NOW - (29 * D + 13 * H), NOW), '1mo ago');
	assert.equal(relativeTime(NOW - 45 * D, NOW), '1mo ago');
	assert.equal(relativeTime(NOW - 75 * D, NOW), '2mo ago');
	assert.equal(relativeTime(NOW - 335 * D, NOW), '11mo ago');
	assert.doesNotMatch(relativeTime(NOW - 40 * D, NOW), /\//);
});

test('12 months and past read in years', () => {
	assert.equal(relativeTime(NOW - 352 * D, NOW), '1y ago');
	assert.equal(relativeTime(NOW - 365 * D, NOW), '1y ago');
	assert.equal(relativeTime(NOW - 400 * D, NOW), '1y ago');
	assert.equal(relativeTime(NOW - 3 * 365 * D, NOW), '3y ago');
	assert.equal(relativeTime(NOW - 10 * 365 * D, NOW), '10y ago');
});

test('months and years follow the future and short suffixes', () => {
	assert.equal(relativeTime(NOW + 60 * D, NOW), 'in 2mo');
	assert.equal(relativeTime(NOW + 60 * D, NOW, false, true), '+2mo');
	assert.equal(relativeTime(NOW - 60 * D, NOW, false, true), '2mo');
	assert.equal(relativeTime(NOW + 2 * 365 * D, NOW), 'in 2y');
	assert.equal(relativeTime(NOW - 2 * 365 * D, NOW, false, true), '2y');
});

test('precision pairs months with days and years with months', () => {
	assert.equal(relativeTime(NOW - 31 * D, NOW, true), '1mo ago');
	assert.equal(relativeTime(NOW - 45 * D, NOW, true), '1mo 14d ago');
	assert.equal(relativeTime(NOW - 97 * D, NOW, true), '3mo 5d ago');
	assert.equal(relativeTime(NOW - 335 * D, NOW, true), '11mo ago');
	assert.equal(relativeTime(NOW - 430 * D, NOW, true), '1y 2mo ago');
	assert.equal(relativeTime(NOW - 3 * 365 * D - D, NOW, true), '3y ago');
	assert.equal(relativeTime(NOW + 430 * D, NOW, true), 'in 1y 2mo');
	assert.equal(relativeTime(NOW + 97 * D, NOW, true, true), '+3mo 5d');
});

test('formatTimestamp threads precision into relative mode', () => {
	assert.equal(formatTimestamp(NOW + D + 15 * H, 'relative', NOW, false, true), 'in 1d 15h');
	assert.equal(formatTimestamp(NOW + D + 15 * H, 'relative', NOW), 'in 2d');
});

test('bad input returns empty string', () => {
	assert.equal(relativeTime('not-a-date', NOW), '');
	assert.equal(relativeTime(null, NOW, true), '');
});
