<script module>
	export const meta = {
		title: 'Status: reconnecting with countdown and Retry',
		caption:
			'toasts.status() is a sticky one-row toast (warn tone, busy spinner, muted detail) that toasts.update() keeps current in place: the countdown ticks in the detail without a re-announce, a busy attempt shows Retry pending and drops the close button and swipe. placement: "top" pins it under --toaster-offset-top while other toasts stay put.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button, Cluster, SegmentedControl, Text, toasts } from '@dorsk/tsumikit';

	const WAIT_S = 5;
	const ATTEMPT_MS = 1500;
	const SUCCEEDS_ON = 3;

	let placement = $state<'top' | 'stack'>('top');
	let id: number | null = null;
	let attempt = 0;
	let left = 0;
	let tick: ReturnType<typeof setInterval> | undefined;
	let trying: ReturnType<typeof setTimeout> | undefined;
	let online = $state(true);

	const retry = { label: 'Retry', run: () => connect() };

	function stop() {
		clearInterval(tick);
		clearTimeout(trying);
	}

	function set(patch: Parameters<typeof toasts.update>[1]) {
		if (id !== null && toasts.items.some((t) => t.id === id && !t.leaving)) {
			toasts.update(id, patch);
			return true;
		}
		stop();
		id = null;
		online = true;
		return false;
	}

	function wait() {
		left = WAIT_S;
		if (!set({ message: 'Connection lost', busy: false, detail: `retry in ${left}s` })) return;
		tick = setInterval(() => {
			left -= 1;
			if (left <= 0) connect();
			else set({ detail: `retry in ${left}s` });
		}, 1000);
	}

	function connect() {
		stop();
		attempt += 1;
		if (!set({ message: 'Reconnecting…', busy: true, detail: `attempt ${attempt}` })) return;
		trying = setTimeout(() => {
			if (attempt < SUCCEEDS_ON) return wait();
			set({ message: 'Back online', tone: 'ok', busy: false, detail: undefined, action: undefined, duration: 2500 });
			id = null;
			online = true;
		}, ATTEMPT_MS);
	}

	function drop() {
		stop();
		attempt = 0;
		online = false;
		id = toasts.status('Connection lost', {
			tone: 'warn',
			action: retry,
			placement: placement === 'top' ? 'top' : undefined
		});
		wait();
	}

	onDestroy(() => {
		stop();
		if (id !== null) toasts.dismiss(id);
	});
</script>

<SegmentedControl
	label="Status toast placement"
	bind:value={placement}
	options={[
		{ value: 'top', label: 'placement: top' },
		{ value: 'stack', label: 'with the stack' }
	]}
/>
<Cluster>
	<Button variant="primary" disabled={!online} onclick={drop}>Drop the connection</Button>
	<Button onclick={() => toasts.ok('Draft saved')}>Fire another toast</Button>
	<Button onclick={() => toasts.status('Syncing 12 files', { busy: true, detail: '4 of 12', duration: 4000 })}>Busy, no action</Button>
</Cluster>
<Text size="sm" tone="muted">The third attempt succeeds and the same toast turns into “Back online”, then leaves on its own.</Text>
