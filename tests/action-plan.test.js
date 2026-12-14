import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
	ACTION_TIERS,
	checkActions,
	duplicateActions,
	inlineAt,
	labelWidth,
	planActions
} from '../src/lib/components/organisms/action-plan.ts';

/** @typedef {import('../src/lib/components/organisms/action-plan.ts').PageAction} PageAction */
/** @type {PageAction} */
const play = { id: 'play', label: 'Play', icon: 'play' };
const icons = (/** @type {number} */ n) =>
	Array.from({ length: n }, (_, i) => /** @type {PageAction} */ ({ id: `a${i}`, label: `Action ${i}`, icon: 'edit' }));

test('the inline set is a prefix that only grows with width, and every secondary is inline or in More', () => {
	for (const n of [0, 1, 3, 8]) {
		const plan = planActions(play, icons(n));
		let previous = 0;
		for (let t = 0; t < ACTION_TIERS.length; t++) {
			const inline = plan.inlineFrom.map((from) => from <= t);
			const k = inline.filter(Boolean).length;
			assert.deepEqual(inline, inline.map((_, i) => i < k), `tier ${t}: inline set is a prefix`);
			assert.ok(k >= previous, 'never shrinks as the bar widens');
			previous = k;
			const moreShown = t < plan.moreUntil;
			assert.equal(moreShown, k < n, `tier ${t}: More shows exactly when something is left out`);
		}
	}
});

test('a phone-width bar keeps the primary, one or two icons and More; a desktop bar caps at maxInline', () => {
	const plan = planActions(play, icons(8));
	const at = (/** @type {number} */ rem) => inlineAt(plan, rem);
	assert.ok(at(18) >= 1 && at(18) <= 3, `288px fits ${at(18)}`);
	assert.equal(at(80), 4);
	assert.equal(inlineAt(planActions(play, icons(8), { maxInline: 6 }), 80), 6);
	assert.equal(planActions(play, icons(8)).moreUntil, ACTION_TIERS.length, 'eight actions always need More at the default cap');
	assert.equal(planActions(play, icons(3)).moreUntil < ACTION_TIERS.length, true);
	assert.equal(planActions(play, []).moreUntil, 0, 'no secondaries, no More');
});

test('text secondaries and wide (CJK) labels cost more than icons', () => {
	assert.ok(labelWidth('ダウンロード') > labelWidth('Download'));
	const text = icons(4).map(({ icon, ...a }) => a);
	assert.ok(inlineAt(planActions(play, text), 22) < inlineAt(planActions(play, icons(4)), 22));
});

test('the component carries one container rule per tier boundary, in step with ACTION_TIERS', async () => {
	const src = await readFile(new URL('../src/lib/components/organisms/ActionBar.svelte', import.meta.url), 'utf8');
	for (let t = 1; t < ACTION_TIERS.length; t++) {
		const w = ACTION_TIERS[t];
		assert.match(src, new RegExp(`@container action-bar \\(max-width: ${(w - 0.001).toFixed(3)}rem\\) \\{\\s*\\.action-bar :global\\(\\.ab-from-${t}\\)`));
		assert.match(src, new RegExp(`@container action-bar \\(min-width: ${w}rem\\) \\{\\s*\\.action-bar :global\\(\\.ab-until-${t}\\)`));
	}
	assert.match(src, new RegExp(`:global\\(\\.ab-off\\),\\s*\\.action-bar :global\\(\\.ab-from-${ACTION_TIERS.length}\\) \\{\\s*display: none;`));
});

test('the same (id, target) twice throws in dev and is reported otherwise; the same id on other targets is fine', (t) => {
	const tracks = [
		{ id: 'play', target: 't1' },
		{ id: 'play', target: 't2' }
	];
	assert.deepEqual(duplicateActions(tracks), []);
	assert.doesNotThrow(() => checkActions(tracks, 'Tracks', true));

	const dup = [{ id: 'play', target: 't1' }, { id: 'queue' }, { id: 'play', target: 't1' }];
	assert.deepEqual(duplicateActions(dup), ['play@t1']);
	assert.throws(() => checkActions(dup, 'Tracks', true), /Tracks: duplicate action \(id@target\) play@t1/);

	const errors = t.mock.method(console, 'error', () => {});
	assert.doesNotThrow(() => checkActions(dup, 'Tracks', false));
	assert.equal(errors.mock.callCount(), 1);
	assert.match(String(errors.mock.calls[0].arguments[0]), /play@t1/);

	assert.deepEqual(duplicateActions([{ id: 'play' }, undefined, { id: 'play' }]), ['play@'], 'primary and a secondary collide');
});
