// The picture inside VoiceBead: light in a bead of smoked glass, drawn on a canvas.
// Every moving picture costs a phone about as much as a CSS animation, whatever is
// in it, so all beads share one slow clock and nothing is drawn while it is quiet.

export type VoiceState =
	| 'listening'
	| 'speaking'
	| 'working'
	| 'waiting'
	| 'needs-you'
	| 'muted'
	| 'idle';

const { min, max, abs, sqrt, sin, cos, exp, PI } = Math;
const clamp = (x: number) => min(1, max(0, x));
const sq = (x: number) => x * x;
/** A soft line where `x` is 0; the factor in front of it says how thin. */
const peak = (x: number) => 1 / (1 + x * x);

/** Light to colour: from black through the dye to white. */
function spectrum(color: number, dim: boolean): Uint32Array {
	const ink = new Uint32Array(1024);
	for (let i = 0; i < ink.length; i++) {
		const t = i / LIGHT;
		let rgb = 0;
		for (let k = 0; k < 24; k += 8) {
			const c = ((color >> (16 - k)) & 255) / 255;
			const dye = dim ? c * 0.28 + 0.54 : c;
			const v = t < 1 ? dye * t ** (2.15 - dye * 1.24) : 1 - (1 - dye) * exp(-(t - 1) * 2.35);
			rgb |= min(255, 5 + Math.round(250 * v)) << k;
		}
		ink[i] = rgb;
	}
	return ink;
}
const LIGHT = 420;

/** Eight numbers for each pixel inside: index, x and y through the glass, radius,
 *  depth, light on the rim, white reflections, alpha. */
const lenses = new Map<number, Float32Array>();
function lens(n: number): Float32Array {
	const known = lenses.get(n);
	if (known) return known;
	const pixels: number[] = [];
	for (let j = 0; j < n; j++) {
		const y = ((j + 0.5) * 2) / n - 1;
		for (let i = 0; i < n; i++) {
			const x = ((i + 0.5) * 2) / n - 1;
			const r = sqrt(x * x + y * y);
			if (r >= 1 + 1 / n) continue;
			const z = sqrt(max(0, 1 - r * r));
			const alpha = Math.round(255 * clamp((1 - r) * n * 0.5 + 0.5));
			const u = 0.79 * x - 0.613 * y;
			const v = 0.613 * x + 0.79 * y;
			const edge = peak(58 * (r - 0.97));
			const rim = (0.2 + 0.43 * v * v + 0.34 * peak(4 * (u - 0.18))) * edge;
			const reflection = peak(4.5 * u) * peak(17 * (v + 0.76 - 0.56 * u * u));
			const glint = v < 0 ? 1.32 * peak((r - 0.901) * 58) * peak(8 * (u + 0.12)) : 0;
			const spark = peak(23 * (u - 0.29)) * peak(31 * (v + 0.814));
			const bounce = v > 0 ? peak(21 * (r - 0.856)) * peak(3 * (u + 0.05)) : 0;
			const grain = ((sin(i * 39.341 + j * 117.172) * 8374.442) % 1) * 0.023;
			const light = rim + 0.4 * reflection + 0.92 * bounce + grain;
			const polish = glint + spark + reflection * 0.31 + 0.28 * edge;
			const depth = clamp(2.6 * z) * (0.51 + 0.49 * z) * (1 - 0.79 * peak(22 * (r - 0.924)));
			const k = 0.91 + 0.36 * (1 - z);
			pixels.push(j * n + i, x * k, y * k, r, depth, light, polish, alpha);
		}
	}
	const lensed = new Float32Array(pixels);
	lenses.set(n, lensed);
	return lensed;
}

const lit = (rgb: number, white: number, alpha: number) => {
	const r = rgb & 255;
	const g = (rgb >> 8) & 255;
	const b = rgb >> 16;
	return (
		(alpha << 24) |
		(r + (((255 - r) * white) >> 8)) |
		((g + (((255 - g) * white) >> 8)) << 8) |
		((b + (((255 - b) * white) >> 8)) << 16)
	);
};

type Painter = (t: number, level: number) => void;

/** What does not follow the sound. `t` turns the swirl of `working`. */
function still(rgba: Uint32Array, n: number, state: VoiceState, color: number): Painter {
	const shape = lens(n);
	const muted = state === 'muted';
	const idle = state === 'idle';
	const ink = spectrum(color, muted);
	const dim = idle ? 0.88 : muted ? 0.63 : 1;
	const shine = (idle || muted ? 0.55 : 0.91) * 208;
	return (t) => {
		for (let p = 0; p < shape.length; p += 8) {
			const x = shape[p + 1];
			const y = shape[p + 2];
			const r = shape[p + 3];
			let power = 0.07;
			if (state === 'working') {
				const w = sin(2 * Math.atan2(y, x) - 13.5 * sqrt(r + 0.04) + 1.5 * r * r + t * TURN);
				power +=
					(0.19 +
						0.62 * sq((w + 1) * 0.5) +
						0.8 * peak(13 * (1 - w)) +
						0.32 * peak(6 * (w - 0.17))) *
						clamp(1.72 - 1.48 * r) *
						clamp(9 * r - 0.37) +
					0.45 * peak(14 * r);
			} else if (state === 'waiting') {
				const line = y - 0.27 + 0.095 * x * x;
				power +=
					0.92 * peak(6 * line) * peak(1.6 * x) +
					0.98 * peak(58 * line) +
					0.52 * peak(9 * (line - 0.2)) +
					0.51 * peak(23 * (line - 0.18 + 0.35 * x * x)) * peak(2 * x);
			} else if (state === 'needs-you') {
				const blade = x * (9 + 14 * y * y);
				power +=
					(1.65 * peak(blade) + 0.75 * peak(0.36 * blade)) * clamp(2.1 - 2.1 * abs(y)) +
					0.48 * peak(30 * (abs(x) - 0.18 - 0.17 * y * y)) * peak(1.8 * y) +
					0.33 * peak(2.2 * y) * peak(1.9 * x);
			} else if (muted) {
				const cut = y + 0.81 * x + 0.025 * x * x;
				if (abs(cut) < 0.108) {
					rgba[shape[p]] = (shape[p + 7] << 24) | 0x060506;
					continue;
				}
				power += 0.09 + 0.14 * r + 0.27 * peak(19 * (abs(cut) - 0.15));
			} else power += 0.19 * peak(3 * (y - 0.55));
			const energy = (shape[p + 4] * power + shape[p + 5]) * dim * LIGHT;
			rgba[shape[p]] = lit(
				ink[min(1023, max(0, energy | 0))],
				min(255, shape[p + 6] * shine) | 0,
				shape[p + 7],
			);
		}
	};
}
const TURN = 1.7;
/** After this the swirl looks the same again. */
const TURN_S = (2 * PI) / TURN;

/** The liquid: a hollow while the user talks, a crest while the voice does. Its light
 *  is worked out once per CSS pixel and stretched, the glass over it stays sharp. */
function liquid(rgba: Uint32Array, n: number, up: boolean, color: number): Painter {
	const shape = lens(n);
	const ink = spectrum(color, false);
	const count = shape.length / 8;
	const g = n >> 1;
	const row = g + 1;
	const field = new Float32Array(row * row);
	const bend = new Float32Array(row * row);
	const curves = new Float32Array(row * 6);
	const at = new Int32Array(count * 2);
	const weight = new Float32Array(count * 5);
	const white = new Uint8Array(count);
	const place = (i: number) => (2 * i) / g - 1;
	for (let j = 0; j < row; j++)
		for (let i = 0; i < row; i++) {
			const r = Math.hypot(place(i), place(j));
			bend[j * row + i] = r < 1 + 3 / g ? 0.91 + 0.36 * (1 - sqrt(max(0, 1 - r * r))) : 0;
		}
	for (let p = 0; p < count; p++) {
		const s = p * 8;
		const gx = min(g - 0.001, (((shape[s] % n) + 0.5) * g) / n);
		const gy = min(g - 0.001, ((((shape[s] / n) | 0) + 0.5) * g) / n);
		const fx = gx % 1;
		const fy = gy % 1;
		const depth = shape[s + 4] * LIGHT;
		at[p * 2] = shape[s];
		at[p * 2 + 1] = (gy | 0) * row + (gx | 0);
		weight[p * 5] = (1 - fx) * (1 - fy) * depth;
		weight[p * 5 + 1] = fx * (1 - fy) * depth;
		weight[p * 5 + 2] = (1 - fx) * fy * depth;
		weight[p * 5 + 3] = fx * fy * depth;
		weight[p * 5 + 4] = shape[s + 5] * LIGHT + 0.07 * depth;
		white[p] = min(255, shape[s + 6] * 0.91 * 208);
	}
	return (t, a) => {
		const motion = 0.16 + 0.84 * a;
		for (let i = 0; i < row; i++) {
			const x = place(i);
			curves[i * 6] = sin(x * 4.4 - t * 1.55);
			curves[i * 6 + 1] = cos(x * 5.5 + t * 1.14);
			curves[i * 6 + 2] = sin(x * 8.6 - t * 1.2);
			curves[i * 6 + 3] = sin(x * 6.4 + t * 1.43) * motion;
			curves[i * 6 + 4] = cos(x * 11.1 - t * 2.28) * motion;
			curves[i * 6 + 5] = cos(x * 3.8 + t * 1.63);
		}
		for (let jj = 0; jj < row; jj++) {
			const j = jj * 6;
			for (let ii = 0; ii < row; ii++) {
				const q = jj * row + ii;
				if (!bend[q]) continue;
				const i = ii * 6;
				const x = place(ii) * bend[q];
				const y = place(jj) * bend[q];
				const b = curves[i + 1];
				const c = curves[i + 2];
				const d = curves[i + 3];
				const u = x + 0.15 * curves[j + 3] + 0.067 * curves[j + 4] * b;
				const v = y + 0.085 * curves[i + 4] * curves[j + 1] + 0.12 * d;
				const surface = up
					? 0.21 +
						(0.14 + 0.16 * a) * curves[i] -
						(0.35 + 0.5 * a) * peak(3.4 * (u - 0.22 * y + 0.1))
					: 0.32 + 0.21 * a - (0.82 + 0.75 * a) * sq(x * 0.81 + u * 0.19);
				const h = v - surface;
				const front = h + (up ? 0.17 : 0.064) * b * curves[j + 2] - 0.056 * c;
				const back =
					0.64 * y +
					0.115 * curves[i + 5] +
					0.13 * d -
					(up ? 0.13 + 0.24 * c + 0.2 * a : surface * 0.57 - 0.08);
				const lip = front + 0.05 * b + 0.16 * curves[j + 3] * c;
				field[q] =
					(0.44 + 0.38 * a) * peak(4.6 * front) +
					0.79 * peak(31 * lip) +
					0.52 * peak(12 * back) +
					0.39 * peak(46 * (back + 0.063)) +
					0.44 * peak(19 * (h - 0.26 * d - 0.08 * c - 0.16)) +
					0.19 * peak(4 * (h - 0.26)) +
					0.41 * peak(35 * (front - 0.09 - 0.14 * c * y)) +
					0.12 * peak(2 * (y - 0.38));
			}
		}
		for (let p = 0, w = 0; p < count; p++, w += 5) {
			const q = at[p * 2 + 1];
			const energy =
				field[q] * weight[w] +
				field[q + 1] * weight[w + 1] +
				field[q + row] * weight[w + 2] +
				field[q + row + 1] * weight[w + 3] +
				weight[w + 4];
			rgba[at[p * 2]] = lit(ink[min(1023, max(0, energy | 0))], white[p], shape[p * 8 + 7]);
		}
	};
}

/** One beat for all beads: the liquid moves on every one, a swirl on every second. */
const BEAT_MS = 1000 / 16;
/** The beat behind another window, and while the page is late with it: something else
 *  needs the processor then, a game or the voice itself. */
const CALM_MS = 1000 / 8;
const LATE_MS = 25;
const CALM_FOR_MS = 2000;
/** How often a quiet bead listens whether the sound is back. */
const QUIET_MS = 100;
/** Below this it is the noise of the room. */
const QUIET = 0.06;
/** The liquid must have moved this far, or its light changed this much, to be drawn
 *  again: less is not to be seen. A voice moves it further on every beat. */
const MOVED = 0.016;
const LOUDER = 0.008;
/** A voice that works turns this long, and after that only while somebody is heard. */
const TURNING_MS = 6000;
/** The one picture shown with reduced motion. */
const POSE = { t: 0.45, level: 0.52 };

export type BeadLook = {
	state: VoiceState;
	color: number;
	size: number;
	active: boolean;
	reduced: boolean;
};

const running = new Set<Bead>();
let timer: ReturnType<typeof setTimeout> | undefined;
let heardAt = -Infinity;
let beats = 0;
let due = Infinity;
let calmUntil = 0;
let calm = false;

function beat() {
	timer = undefined;
	if (document.hidden) return;
	const now = performance.now();
	if (now - due > LATE_MS) calmUntil = now + CALM_FOR_MS;
	calm = now < calmUntil || !document.hasFocus();
	beats++;
	let next = Infinity;
	for (const bead of running) next = min(next, bead.tick(now));
	if (next === BEAT_MS && calm) next = CALM_MS;
	due = now + next;
	if (next < Infinity) timer = setTimeout(beat, max(4, next - (performance.now() - now)));
}
function wake() {
	if (timer !== undefined) clearTimeout(timer);
	due = Infinity;
	timer = running.size && !document.hidden ? setTimeout(beat, BEAT_MS) : undefined;
}

export class Bead {
	private look: BeadLook | undefined;
	private image: ImageData | undefined;
	private paint: Painter = () => {};
	private loop: (ImageData | undefined)[] = [];
	private shown = -1;
	private since = 0;
	private last = 0;
	private drawnPhase = 0;
	private drawnLevel = 0;
	private phase = Math.random() * 60;
	private flow = 1;
	private loudAt = 0;
	private heard = 0;
	private readonly level: () => number;
	private readonly ctx: CanvasRenderingContext2D | null;

	constructor(
		private readonly canvas: HTMLCanvasElement,
		level: () => number,
	) {
		this.level = level;
		this.ctx = canvas.getContext('2d');
		if (!running.size) document.addEventListener('visibilitychange', wake);
		running.add(this);
	}

	set(look: BeadLook) {
		const was = this.look;
		if (was && (Object.keys(look) as (keyof BeadLook)[]).every((k) => was[k] === look[k])) return;
		this.look = look;
		if (!this.ctx) return;
		const n = Math.round(look.size) * 2;
		if (this.canvas.width !== n || !this.image) {
			this.canvas.width = this.canvas.height = n;
			this.image = this.ctx.createImageData(n, n);
		}
		const { state } = look;
		const rgba = new Uint32Array(this.image.data.buffer);
		const wave = state === 'listening' || state === 'speaking';
		this.paint = wave
			? liquid(rgba, n, state === 'speaking', look.color)
			: still(rgba, n, state, look.color);
		this.loop = [];
		this.shown = -1;
		const now = performance.now();
		if (was?.state !== state) {
			this.since = this.loudAt = now;
			this.flow = 1;
			this.heard = 0;
		}
		this.last = now;
		this.draw(look.reduced ? POSE.t : this.phase, look.reduced ? POSE.level : this.heard);
		wake();
	}

	/** Draws what is due and says in how many ms to come back. */
	tick(now: number): number {
		const look = this.look;
		if (!look || look.reduced) return Infinity;
		if (look.state === 'working') return this.swirl(now, look.active);
		if (look.state !== 'listening' && look.state !== 'speaking') return Infinity;
		const dt = min(0.2, (now - this.last) / 1000);
		this.last = now;
		const level = clamp(this.level());
		if (level > QUIET) this.loudAt = now;
		const loud = now - this.loudAt < 700;
		this.heard += (level - this.heard) * (1 - exp(-dt * (level > this.heard ? 16 : 7)));
		this.flow += ((loud ? 1 : 0) - this.flow) * (1 - exp(-dt * 4));
		if (!loud && this.flow < 0.03) return QUIET_MS;
		heardAt = now;
		this.phase += dt * this.flow;
		if (this.phase - this.drawnPhase >= MOVED || abs(this.heard - this.drawnLevel) >= LOUDER)
			this.draw(this.phase, this.heard);
		return BEAT_MS;
	}

	destroy() {
		running.delete(this);
		if (!running.size) document.removeEventListener('visibilitychange', wake);
		wake();
	}

	private swirl(now: number, active: boolean): number {
		if (!active && now - heardAt > QUIET_MS && now - this.since > TURNING_MS) {
			this.last = now;
			return Infinity;
		}
		if (beats % 2 && !calm) return BEAT_MS;
		this.phase += min(200, now - this.last) / 1000;
		this.last = now;
		const frames = Math.round((TURN_S * 500) / BEAT_MS);
		const i = (((this.phase % TURN_S) / TURN_S) * frames) | 0;
		if (i !== this.shown && this.image) {
			this.shown = i;
			const known = this.loop[i];
			if (known) this.ctx?.putImageData(known, 0, 0);
			else {
				this.draw((i / frames) * TURN_S, 0);
				this.loop[i] = new ImageData(new Uint8ClampedArray(this.image.data), this.image.width);
			}
		}
		return BEAT_MS;
	}

	private draw(t: number, level: number) {
		this.drawnPhase = t;
		this.drawnLevel = level;
		this.paint(t, level);
		if (this.image) this.ctx?.putImageData(this.image, 0, 0);
	}
}

/** The caret colour of `node` as 0xRRGGBB: a theme change fades every text colour,
 *  and `color` would be read on its way there. */
export function colorOf(node: Element): number {
	const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!ctx) return 0xffffff;
	ctx.canvas.width = ctx.canvas.height = 1;
	ctx.fillStyle = getComputedStyle(node).caretColor;
	ctx.fillRect(0, 0, 1, 1);
	const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
	return (r << 16) | (g << 8) | b;
}
