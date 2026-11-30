import { browser } from '#lib/env.js';
import {
	AUTO_THEME,
	chooseTheme,
	DEFAULT_LOOK,
	DEFAULT_THEME_PREFERENCE,
	type LookId,
	parseLook,
	preferenceFrom,
	resolveTheme,
	type SlotOf,
	type ThemeChoice,
	type ThemePreference,
	themePrepaint,
} from '#lib/theme-mode.js';
import { type PersistOptions, readStorage, removeStorage, writeStorage } from './storage';

// Theme registry. Built-ins live in THEMES (+ one [data-theme="id"] block in
// styles/themes.css); consumers append their own with theme.register() and ship
// the matching block in their own stylesheet. `themeColor` drives the mobile
// browser-chrome <meta theme-color>; `mode` groups the theme into the picker's
// light/dark sections.
//
// `tsumikit-theme` holds a {mode,light,dark} blob; a bare theme id there is a
// legacy value and migrates through `preferenceFrom`. The blob also carries
// `look` when it is not the default.
const KEY = 'tsumikit-theme';
const SCHEME_QUERY = '(prefers-color-scheme: dark)';

export const THEMES = [
	// ── Light ── bright, paper-white surfaces
	{ id: 'light', label: 'Light', icon: '☀', themeColor: '#f6f7f9', mode: 'light' },
	{
		id: 'highcontrast',
		label: 'High Contrast Light',
		icon: '◻',
		themeColor: '#ffffff',
		mode: 'light',
	},
	// ── Medium-light (TSU-1) ── easy on the eyes, not blinding, distinct bases
	{ id: 'gruvboxlight', label: 'Gruvbox Light', icon: '◇', themeColor: '#fbf1c7', mode: 'light' },
	{
		id: 'solarizedlight',
		label: 'Solarized Light',
		icon: '◑',
		themeColor: '#fdf6e3',
		mode: 'light',
	},
	{
		id: 'everforestlight',
		label: 'Everforest Light',
		icon: '✾',
		themeColor: '#fdf6e3',
		mode: 'light',
	},
	{ id: 'rosepinedawn', label: 'Rosé Pine Dawn', icon: '✿', themeColor: '#faf4ed', mode: 'light' },
	{ id: 'latte', label: 'Catppuccin Latte', icon: 'L', themeColor: '#eff1f5', mode: 'light' },
	{ id: 'nordlight', label: 'Nord Light', icon: 'n', themeColor: '#eceff4', mode: 'light' },
	{ id: 'tokyoday', label: 'Tokyo Night Day', icon: '✧', themeColor: '#e1e2e7', mode: 'light' },
	{ id: 'kanagawalotus', label: 'Kanagawa Lotus', icon: '❁', themeColor: '#f2ecbc', mode: 'light' },
	{ id: 'sepia', label: 'Sepia', icon: '✶', themeColor: '#f4ecd8', mode: 'light' },
	// ── Dim light ── muted gray bases, well below paper-white
	{ id: 'stone', label: 'Stone', icon: '◌', themeColor: '#d6d1c7', mode: 'light' },
	{ id: 'fog', label: 'Fog', icon: '≋', themeColor: '#cdd4dc', mode: 'light' },
	{ id: 'sage', label: 'Sage', icon: '❧', themeColor: '#cfd6c9', mode: 'light' },
	// ── Dark ──
	{ id: 'dark', label: 'Dark', icon: '☾', themeColor: '#0f1115', mode: 'dark' },
	{ id: 'colorblind', label: 'Color-blind safe', icon: '◐', themeColor: '#16181d', mode: 'dark' },
	{ id: 'mocha', label: 'Catppuccin Mocha', icon: 'M', themeColor: '#1e1e2e', mode: 'dark' },
	{ id: 'dracula', label: 'Dracula', icon: 'D', themeColor: '#282a36', mode: 'dark' },
	{ id: 'nord', label: 'Nord', icon: 'N', themeColor: '#2e3440', mode: 'dark' },
	{ id: 'tokyonight', label: 'Tokyo Night', icon: '✦', themeColor: '#1a1b26', mode: 'dark' },
	{ id: 'gruvbox', label: 'Gruvbox', icon: '◆', themeColor: '#282828', mode: 'dark' },
	{ id: 'solarized', label: 'Solarized Dark', icon: '◒', themeColor: '#002b36', mode: 'dark' },
	{ id: 'rosepine', label: 'Rosé Pine', icon: '❀', themeColor: '#191724', mode: 'dark' },
	{ id: 'onedark', label: 'One Dark', icon: '①', themeColor: '#282c34', mode: 'dark' },
	{ id: 'everforest', label: 'Everforest', icon: '☘', themeColor: '#2d353b', mode: 'dark' },
	{ id: 'monokai', label: 'Monokai', icon: '✸', themeColor: '#272822', mode: 'dark' },
	{ id: 'amoled', label: 'AMOLED (high contrast)', icon: '◼', themeColor: '#000000', mode: 'dark' },
	// ── Dim dark ── lifted gray bases, well above near-black
	{ id: 'slate', label: 'Slate', icon: '▤', themeColor: '#3a414b', mode: 'dark' },
	{ id: 'moss', label: 'Moss', icon: '❦', themeColor: '#383f36', mode: 'dark' },
	{ id: 'espresso', label: 'Espresso', icon: '◉', themeColor: '#463a31', mode: 'dark' },
	{ id: 'zenburn', label: 'Zenburn', icon: 'Z', themeColor: '#3f3f3f', mode: 'dark' },
] as const;

/** Pre-paint script for the built-in themes; inline it in <head>. */
export const THEME_PREPAINT = themePrepaint(KEY, THEMES);
/** CSP `script-src` hash of `THEME_PREPAINT`; matches only when it is the whole body of its own `<script>`. */
export const THEME_PREPAINT_HASH = 'sha256-Y77g/7xsP2Ma6+fbGMHJXWMJiUrxoeutq+mVDs77Ifs=';

export type Mode = (typeof THEMES)[number]['id'];
export type ThemeMode = (typeof THEMES)[number]['mode'];
export type ThemeId = Mode | (string & {});
export interface ThemeDef {
	id: ThemeId;
	label: string;
	mode: ThemeMode;
	icon?: string;
	themeColor?: string;
}

const FALLBACK_ICON = '◈';

class Theme {
	current = $state<ThemeId>('dark');
	/** True while the system asks for a dark scheme; only read in `auto`. */
	systemDark = $state(false);
	pref = $state<ThemePreference>(DEFAULT_THEME_PREFERENCE);
	/** Called with the new preference whenever the user changes it, so an app
	 *  can mirror it into its own (server-side) settings. */
	onchange?: (pref: ThemePreference) => void;
	readonly fallbackIcon = FALLBACK_ICON;
	private registered = $state<ThemeDef[]>([]);
	private fallback: ThemeId = 'dark';
	private saved: string | null = null;
	private stored = false;
	private persistent = true;

	constructor() {
		if (browser) {
			const mq = typeof matchMedia === 'function' ? matchMedia(SCHEME_QUERY) : null;
			this.systemDark = mq?.matches ?? false;
			mq?.addEventListener?.('change', (e) => {
				this.systemDark = e.matches;
				this.paint();
			});
			this.saved = readStorage(KEY);
			this.stored = this.saved !== null;
			this.resolve();
		}
	}
	get slotOf(): SlotOf {
		return (id) => this.all.find((t) => t.id === id)?.mode ?? null;
	}
	/** `auto`, or the pinned slot. */
	get mode(): ThemeChoice {
		return this.pref.mode;
	}
	/** The theme id painted for the current preference. */
	get resolved(): ThemeId {
		return resolveTheme(this.pref, this.systemDark);
	}
	/** What a picker shows as selected: `auto`, or the pinned slot's theme id. */
	get choice(): string {
		return this.pref.mode === AUTO_THEME ? AUTO_THEME : this.resolved;
	}
	get all(): readonly ThemeDef[] {
		const byId = new Map<string, ThemeDef>();
		for (const t of THEMES) byId.set(t.id, t);
		for (const t of this.registered) byId.set(t.id, t);
		return [...byId.values()];
	}
	has(id: string | null | undefined): id is ThemeId {
		return id != null && this.all.some((t) => t.id === id);
	}
	register(defs: ThemeDef | ThemeDef[]) {
		const list = Array.isArray(defs) ? defs : [defs];
		this.registered = [...this.registered.filter((r) => !list.some((d) => d.id === r.id)), ...list];
		this.resolve();
	}
	setDefault(id: ThemeId) {
		this.fallback = id;
		this.resolve();
	}
	private resolve() {
		this.pref = this.read();
		this.paint();
	}
	private read(): ThemePreference {
		const seed = chooseTheme(DEFAULT_THEME_PREFERENCE, this.fallback, this.slotOf);
		if (!this.saved) return seed;
		let blob: Partial<ThemePreference> | null = null;
		try {
			const parsed: unknown = JSON.parse(this.saved);
			if (parsed && typeof parsed === 'object') blob = parsed as Partial<ThemePreference>;
		} catch {}
		const pref = preferenceFrom(
			blob
				? { themeMode: blob.mode, lightTheme: blob.light, darkTheme: blob.dark }
				: { theme: this.saved },
			this.slotOf,
			seed,
		);
		return withLook(pref, blob?.look);
	}
	/** The active structural look; `default` when none is set. */
	get look(): LookId {
		return parseLook(this.pref.look);
	}
	private paint() {
		this.current = this.resolved;
		this.apply();
	}
	/** Call before the first render, ahead of `hydrate()`. */
	configure({ persist }: PersistOptions = {}) {
		if (persist === undefined || persist === this.persistent) return;
		this.persistent = persist;
		if (persist || !browser) return;
		removeStorage(KEY);
		if (!this.stored) return;
		this.stored = false;
		this.saved = null;
		this.resolve();
	}
	private persist() {
		this.saved = JSON.stringify(this.pref);
		this.stored = false;
		if (browser && this.persistent) writeStorage(KEY, this.saved);
		this.onchange?.(this.pref);
	}
	private apply() {
		if (!browser) return;
		const root = document.documentElement;
		root.setAttribute('data-theme', this.current);
		root.setAttribute('data-mode', this.option.mode);
		if (this.look === DEFAULT_LOOK) root.removeAttribute('data-look');
		else root.setAttribute('data-look', this.look);
		const color = this.option.themeColor;
		if (color)
			document
				.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
				?.setAttribute('content', color);
	}
	get option(): ThemeDef {
		return this.all.find((t) => t.id === this.current) ?? this.all[0];
	}
	get label(): string {
		return this.option.label;
	}
	get icon(): string {
		return this.option.icon ?? FALLBACK_ICON;
	}
	get next(): ThemeDef {
		const all = this.all;
		const i = all.findIndex((t) => t.id === this.current);
		return all[(i + 1) % all.length];
	}
	toggle() {
		this.set(this.next.id);
	}
	set(mode: ThemeId) {
		this.choose(mode);
	}
	/** A picker choice: `auto`, or a theme id, which also becomes its slot's
	 *  remembered theme. An unregistered id is ignored. */
	choose(choice: string): ThemePreference {
		this.pref = chooseTheme(this.pref, choice, this.slotOf);
		this.paint();
		this.persist();
		return this.pref;
	}
	/** Pick a look; unknown ids fall back to the default look. */
	setLook(look: string): ThemePreference {
		this.pref = withLook(this.pref, look);
		this.apply();
		this.persist();
		return this.pref;
	}
	/** Replay a preference an app persisted itself, without echoing it back
	 *  through `onchange`. A preference without `look` keeps the current one. */
	hydrate(pref: ThemePreference) {
		this.pref = withLook(pref, 'look' in pref ? pref.look : this.pref.look);
		this.saved = JSON.stringify(this.pref);
		this.stored = false;
		this.paint();
	}
}

function withLook(pref: ThemePreference, look: unknown): ThemePreference {
	const { look: _, ...rest } = pref;
	const id = parseLook(look);
	return id === DEFAULT_LOOK ? rest : { ...rest, look: id };
}

export const theme = new Theme();
