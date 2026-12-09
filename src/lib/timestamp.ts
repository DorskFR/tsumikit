// Pure date-formatting helpers behind <Timestamp> — the logic lives here (and
// stays unit-testable / framework-free) while the component owns only the
// display-mode switching and the popover. Everything accepts the same loose
// `TimeInput` (Date | epoch ms | ISO string) and tolerates bad input by
// returning '' rather than throwing, so a single malformed value never takes
// down a table row.

export type TimeInput = Date | number | string;

/**
 * Which slice of the instant the inline text shows. Orthogonal to the zone:
 * `date`/`time`/`datetime`/`short-iso` honour the `utc` flag, while `iso` is
 * always UTC (by definition) and `relative` is zoneless.
 */
export type TimestampMode = 'date' | 'time' | 'datetime' | 'relative' | 'iso' | 'short-iso';

/**
 * Coerce a loose input to a Date, or null when it's missing or can't be parsed.
 * Accepting null/undefined lets callers pass an optional field straight through
 * — the empty case lands on the same "no date" path as bad input.
 */
export function toDate(value: TimeInput | null | undefined): Date | null {
	if (value == null) return null;
	const d = value instanceof Date ? value : new Date(value);
	return Number.isNaN(d.getTime()) ? null : d;
}

/** Full ISO 8601, UTC — `2026-06-14T07:30:00.000Z`. */
export function toISO(d: Date): string {
	return d.toISOString();
}

/**
 * Locale-formatted date and/or time, in the viewer's zone or UTC. The single
 * `Intl`-backed formatter behind the `date`/`time`/`datetime` modes — splitting
 * the slice (what) from the zone (where) so a date-only field can render `utc`
 * without the off-by-one a local midnight-UTC value otherwise shows.
 */
export function toLocale(
	d: Date,
	parts: 'date' | 'time' | 'datetime' = 'datetime',
	utc = false,
): string {
	const opts: Intl.DateTimeFormatOptions = {};
	if (utc) opts.timeZone = 'UTC';
	if (parts !== 'time') {
		opts.year = 'numeric';
		opts.month = 'numeric';
		opts.day = 'numeric';
	}
	if (parts !== 'date') {
		opts.hour = '2-digit';
		opts.minute = '2-digit';
		opts.second = '2-digit';
	}
	return new Intl.DateTimeFormat(undefined, opts).format(d);
}

/**
 * Calendar date as `YYYY-MM-DD`, locale-independent — in UTC or, with
 * `utc=false`, the viewer's zone (so a local evening past midnight UTC still
 * reads as the viewer's day).
 */
export function toShortISO(d: Date, utc = true): string {
	const y = utc ? d.getUTCFullYear() : d.getFullYear();
	const m = (utc ? d.getUTCMonth() : d.getMonth()) + 1;
	const day = utc ? d.getUTCDate() : d.getDate();
	const pad = (n: number, w = 2) => String(n).padStart(w, '0');
	return `${pad(y, 4)}-${pad(m)}-${pad(day)}`;
}

/** Unix epoch in whole seconds. */
export function toEpochSeconds(d: Date): number {
	return Math.floor(d.getTime() / 1000);
}

/** The viewer's IANA time zone — `Asia/Tokyo`, `UTC`, … */
export function localTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const MIN = 60;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
const MONTH = YEAR / 12;

/**
 * "3m ago", "2h ago", "5d ago", "2mo ago", "3y ago" — past-relative,
 * coarsening as it ages. Months and years are average lengths (a twelfth of
 * 365.25 days), so the result stays zoneless. Future instants read "in 3m"
 * etc. `now` is injectable so callers (and tests) control the clock.
 *
 * The single-unit form **rounds to the nearest** unit (not truncating), so an
 * instant 1d 15h away reads "in 2d" rather than the misleading "in 1d", and the
 * rounding carries across boundaries (23h40m → "1d"). Pass `precision` for the
 * two-unit form — "1d 15h", "1h 55m" — which keeps the coarse unit exact and
 * shows the remainder instead of rounding it away ("3mo 5d", "1y 2mo").
 */
export function relativeTime(
	value: TimeInput | null | undefined,
	now: number = Date.now(),
	precision = false,
	short = false,
): string {
	const d = toDate(value);
	if (!d) return '';
	const deltaMs = now - d.getTime();
	const future = deltaMs < 0;
	const secs = Math.floor(Math.abs(deltaMs) / 1000);
	const suffix = (s: string) => (short ? (future ? `+${s}` : s) : future ? `in ${s}` : `${s} ago`);

	if (secs < MIN) return suffix(`${secs}s`);

	if (precision) {
		if (secs < HOUR) {
			const m = Math.floor(secs / MIN);
			const s = secs % MIN;
			return suffix(s ? `${m}m ${s}s` : `${m}m`);
		}
		if (secs < DAY) {
			const h = Math.floor(secs / HOUR);
			const m = Math.floor((secs % HOUR) / MIN);
			return suffix(m ? `${h}h ${m}m` : `${h}h`);
		}
		if (secs < MONTH) {
			const days = Math.floor(secs / DAY);
			const h = Math.floor((secs % DAY) / HOUR);
			return suffix(h ? `${days}d ${h}h` : `${days}d`);
		}
		if (secs < YEAR) {
			const mo = Math.floor(secs / MONTH);
			const days = Math.floor((secs % MONTH) / DAY);
			return suffix(days ? `${mo}mo ${days}d` : `${mo}mo`);
		}
		const y = Math.floor(secs / YEAR);
		const mo = Math.floor((secs % YEAR) / MONTH);
		return suffix(mo ? `${y}y ${mo}mo` : `${y}y`);
	}

	const mins = Math.round(secs / MIN);
	if (mins < 60) return suffix(`${mins}m`);
	const hrs = Math.round(secs / HOUR);
	if (hrs < 24) return suffix(`${hrs}h`);
	const days = Math.round(secs / DAY);
	if (days < 30) return suffix(`${days}d`);
	const months = Math.round(secs / MONTH);
	if (months < 12) return suffix(`${months}mo`);
	return suffix(`${Math.round(secs / YEAR)}y`);
}

/**
 * Render a date in the chosen inline mode. `utc` selects UTC over the viewer's
 * zone for the date/time/datetime/short-iso modes (ignored by `iso`, always
 * UTC, and `relative`, zoneless). Returns '' for unparseable input.
 */
export function formatTimestamp(
	value: TimeInput | null | undefined,
	mode: TimestampMode,
	now?: number,
	utc = false,
	precision = false,
	short = false,
): string {
	const d = toDate(value);
	if (!d) return '';
	switch (mode) {
		case 'iso':
			return toISO(d);
		case 'short-iso':
			return toShortISO(d, utc);
		case 'date':
		case 'time':
		case 'datetime':
			return toLocale(d, mode, utc);
		case 'relative':
			return relativeTime(d, now, precision, short);
	}
}
