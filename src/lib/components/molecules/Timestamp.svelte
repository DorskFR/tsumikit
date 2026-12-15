<script lang="ts">
	import { kitLabel } from '#lib/labels.svelte.js';
	// A timestamp you can read six ways and inspect in one place. Inline it
	// renders in the chosen `mode` (date / time / datetime / relative / iso /
	// short-iso),
	// in the viewer's zone or UTC via the `utc` flag; by default hovering (fine
	// pointers) or clicking it opens a popover that lays out the same instant as ISO-UTC, local, relative,
	// the IANA zone and the unix epoch — so the one value answers "when,
	// exactly?" without leaving the row. The popover is read-only
	// unless you opt into `selectable`, which adds buttons to switch the inline
	// display mode (handy in a demo / settings surface, rarely in a data row).
	//
	// All formatting is delegated to the pure helpers in `#lib/timestamp.js`; this
	// component owns only the mode state, the live tick for relative mode, and
	// the popover chrome. The trigger is a real <time datetime> element for
	// machine-readability and a11y.
	import Popover from './Popover.svelte';
	import {
		formatTimestamp,
		localTimeZone,
		relativeTime,
		toDate,
		toEpochSeconds,
		toISO,
		toLocale,
		type TimeInput,
		type TimestampMode
	} from '#lib/timestamp.js';

	type Tone = 'inherit' | 'default' | 'muted' | 'faint' | 'danger' | 'accent';
	type Size = 'xs' | 'sm' | 'base' | 'md' | 'lg' | 'xl' | '2xl';

	let {
		value,
		mode = 'datetime',
		utc = false,
		precision = false,
		details = true,
		selectable = false,
		mono = false,
		tone = 'muted',
		size,
		short = false,
		tickMs = 30_000,
		class: klass = '',
		style: styleProp = '',
	}: {
		/** The instant: a Date, epoch milliseconds, or an ISO/parseable string.
		 *  null/undefined (or unparseable input) renders an inert "—". */
		value: TimeInput | null | undefined;
		/** Inline display mode. Default 'datetime'. */
		mode?: TimestampMode;
		/** Render the date/time/datetime/short-iso modes in UTC rather than the
		 *  viewer's zone. Default false. Ignored by 'iso' (always UTC) and 'relative'
		 *  (zoneless). Handy for calendar-date fields, where a local midnight-UTC
		 *  value would otherwise show the wrong day. */
		utc?: boolean;
		/** Relative mode only: render two units ("1d 15h", "1h 55m") instead of a
		 *  single rounded unit. Default false. */
		precision?: boolean;
		/** Hover or click to open the details popover (UTC / local / relative / zone /
		 *  epoch). Default true. When false, renders as a bare inline <time>. */
		details?: boolean;
		/** Add mode-switch buttons inside the popover so the viewer can change the
		 *  inline display mode. Default false. Implies `details`. */
		selectable?: boolean;
		/** Render in the monospace font (tabular figures stay on regardless). */
		mono?: boolean;
		/** Text colour, mirroring <Text> tones. Default 'muted' — timestamps read
		 *  as subdued metadata; pass 'inherit' to blend with surrounding copy. */
		tone?: Tone;
		/** Font size, mirroring <Text> sizes (maps to --fs-* tokens). Omit to
		 *  inherit the surrounding size. */
		size?: Size;
		/** Relative mode without the "ago" suffix ("6m", "2h", "3d"). */
		short?: boolean;
		/** How often relative mode re-renders so "3m ago" stays fresh. */
		tickMs?: number;
		class?: string;
		style?: string;
	} = $props();

	// User's in-popover choice overrides the `mode` prop; until they pick, we
	// follow the prop (so a parent can still drive it reactively). Deriving —
	// rather than seeding $state from a prop — keeps both behaviours and avoids
	// capturing only the prop's initial value.
	let override = $state<TimestampMode | null>(null);
	const current = $derived(override ?? mode);
	// Live clock for relative mode only — a single timer that exists solely while
	// relative is on screen, so static modes cost nothing.
	let now = $state(Date.now());
	$effect(() => {
		if (current !== 'relative') return;
		const t = setInterval(() => (now = Date.now()), tickMs);
		return () => clearInterval(t);
	});

	const date = $derived(toDate(value));
	const label = $derived(formatTimestamp(value, current, now, utc, precision, short));
	// datetime= wants a valid ISO string; omit it entirely on bad input.
	const machine = $derived(date ? toISO(date) : undefined);
	const showPopover = $derived(details || selectable);
	const cls = $derived(`ts tone-${tone}${mono ? ' mono' : ''} ${klass}`);
	// Size maps straight onto the --fs-* scale; null leaves font-size unset so the
	// timestamp inherits its surrounding run.
	const sizeVar = $derived(size ? `var(--fs-${size})` : null);

	// The label ellipsizes, not the trigger, so the trigger's touch slab is not clipped; the full value stays in its name.
	const TRIGGER_FIT = 'display: inline-flex; min-width: 0; max-width: 100%; vertical-align: top';

	const MODES: { id: TimestampMode; name: string }[] = $derived([
		{ id: 'date', name: kitLabel('date') },
		{ id: 'time', name: kitLabel('time') },
		{ id: 'datetime', name: kitLabel('dateTime') },
		{ id: 'relative', name: kitLabel('relative') },
		{ id: 'iso', name: 'ISO' },
		{ id: 'short-iso', name: 'YYYY-MM-DD' }
	]);

	const rows = $derived(
		date
			? [
					{ k: 'UTC', v: toISO(date) },
					{ k: kitLabel('localTime'), v: toLocale(date, 'datetime') },
					{ k: kitLabel('relative'), v: relativeTime(date, now, true) },
					{ k: kitLabel('timeZone'), v: localTimeZone() },
					{ k: kitLabel('unixTime'), v: String(toEpochSeconds(date)) }
				]
			: []
	);
</script>

{#if !date}
	<!-- Unparseable input: degrade to an inert dash rather than empty text. -->
	<time class="{cls} ts-invalid" data-tsu="Timestamp" style={styleProp} style:font-size={sizeVar}>—</time>
{:else if showPopover}
	<Popover label="{label}, details" placement="bottom-start" openOn="hover" bare style={TRIGGER_FIT}>
		{#snippet trigger()}
			<time class="{cls} ts-trigger" data-tsu="Timestamp" style={styleProp} style:font-size={sizeVar} datetime={machine}>{label}</time>
		{/snippet}
		<div class="ts-panel">
			{#if selectable}
				<div class="ts-modes" role="group" aria-label={kitLabel('displayMode')}>
					{#each MODES as m (m.id)}
						<!-- tsumikit-lint-ignore no-raw-control -- a mode cell of the timestamp format switcher -->
						<button
							type="button"
							class="ts-mode"
							class:active={current === m.id}
							title={m.name}
							aria-pressed={current === m.id}
							onclick={() => (override = m.id)}
						>
							{m.name}
						</button>
					{/each}
				</div>
			{/if}
			<dl class="ts-details">
				{#each rows as row (row.k)}
					<dt>{row.k}</dt>
					<dd>{row.v}</dd>
				{/each}
			</dl>
		</div>
	</Popover>
{:else}
	<time class={cls} data-tsu="Timestamp" style={styleProp} style:font-size={sizeVar} datetime={machine}>{label}</time>
{/if}

<style>
	.ts {
		font-variant-numeric: tabular-nums;
	}
	.mono {
		font-family: var(--font-mono);
	}
	/* Tones mirror <Text>; 'inherit' deliberately sets no colour so the timestamp
	   blends into surrounding copy. */
	.tone-default {
		color: var(--text);
	}
	.tone-muted {
		color: var(--text-muted);
	}
	.tone-faint {
		color: var(--text-faint);
	}
	.tone-danger {
		color: var(--danger-text);
	}
	.tone-accent {
		color: var(--accent-text);
	}
	.ts-invalid {
		color: var(--text-muted);
	}
	.ts-trigger {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
		border-radius: var(--r-sm);
		text-decoration-line: underline;
		text-decoration-style: dotted;
		text-underline-offset: 2px;
		text-decoration-color: var(--border-strong);
	}
	.ts-trigger:focus-visible {
		text-decoration-color: currentColor;
	}
	@media (hover: hover) and (pointer: fine) {
		.ts-trigger:hover {
			text-decoration-color: currentColor;
		}
		.ts-mode:hover {
			background: var(--bg-elevated-2);
			color: var(--text);
			transition-duration: var(--dur-instant);
		}
	}

	.ts-panel {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		padding: var(--sp-1);
	}
	.ts-modes {
		display: flex;
		gap: var(--sp-1);
	}
	.ts-mode {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: var(--sp-1) var(--sp-2);
		border: var(--edge-width) solid var(--btn-edge);
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--text-muted);
		font-size: var(--fs-xs);
		cursor: pointer;
		transition:
			background var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}
	.ts-mode.active {
		background: var(--bg-elevated-2);
		color: var(--text);
		border-color: var(--text);
	}
	.ts-details {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--sp-1) var(--sp-2);
		margin: 0;
		font-size: var(--fs-xs);
	}
	.ts-details dt {
		color: var(--text-muted);
		white-space: nowrap;
	}
	.ts-details dd {
		margin: 0;
		color: var(--text);
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}
</style>
