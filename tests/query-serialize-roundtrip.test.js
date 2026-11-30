import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from '../src/lib/query/parser.ts';
import { serialize } from '../src/lib/query/query.ts';

/** @type {import('../src/lib/query/schema.ts').Schema} */
const schema = {
	fields: [
		{ name: 'artist', label: 'Artist', type: 'string' },
		{ name: 'title', label: 'Title', type: 'string' },
		{ name: 'year', label: 'Year', type: 'number' },
		{ name: 'genre', label: 'Genre', type: 'enum', options: [{ value: 'house', label: 'house' }] },
	],
};

/** @param {unknown} v */
function strip(v) {
	return JSON.parse(JSON.stringify(v, (k, x) => (k === 'span' ? undefined : x)));
}

/** @param {string} x */
function assertRoundTrip(x) {
	const first = parse(x, schema);
	const text = serialize(first);
	const second = parse(text, schema);
	assert.deepEqual(strip(second), strip(first), `${x} -> ${text}`);
}

test('ticket scenarios keep the phrase as text', () => {
	assert.deepEqual(strip(parse('"artist:daft"', schema).root), { kind: 'text', value: 'artist:daft' });
	assertRoundTrip('"artist:daft"');
	assert.deepEqual(strip(parse('"rock and roll"', schema).root), {
		kind: 'text',
		value: 'rock and roll',
	});
	assertRoundTrip('"rock and roll"');
	assert.deepEqual(strip(parse('"or"', schema).root), { kind: 'text', value: 'or' });
	assertRoundTrip('"or"');
	assert.equal(serialize(parse('"or"', schema)), '"or"');
});

const CASES = [
	'"AND"',
	'"Not"',
	'"oR"',
	'"rock AND roll"',
	'"rock And roll"',
	'"this or that"',
	'"not now"',
	'"and."',
	'"artist: daft"',
	'"artist!:x"',
	'"year>=2020"',
	'"year <2020"',
	'"title=foo"',
	'"artist!=bar"',
	'"genre in (house)"',
	'"genre in house"',
	'"genre in"',
	'"Artist:Daft"',
	'"unknown:field"',
	'"say \\"hi\\" or bye"',
	'"a \\"and\\" b"',
	'"C:\\\\foo and bar"',
	'"two  spaces"',
	'" padded "',
	"\"'tis or not\"",
	'NOT "rock and roll"',
	'NOT "artist:daft" OR "or"',
	'-"not this"',
	'artist:daft "and" title:x',
	'genre in (house, "and or") "year>1"',
	'(a OR "b and c") NOT "not"',
	'rock AND roll',
	'rock AND roll OR "and"',
	'"x" AND "y"',
	'band oracle notary android',
	'and-x or_y not1',
	'"in" "within"',
];

for (const x of CASES) {
	test(`round-trips ${x}`, () => assertRoundTrip(x));
}

test('plain text and filters stay bare', () => {
	assert.equal(serialize(parse('daft punk', schema)), 'daft punk');
	assert.equal(serialize(parse('band oracle', schema)), 'band oracle');
	assert.equal(serialize(parse('artist:daft', schema)), 'artist:daft');
});
