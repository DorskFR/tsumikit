const TITLES = {
	short: 'Mrs. Doubtfire',
	longEn: 'The Incredibly Long and Winding Original Motion Picture Soundtrack Recorded Live at the Royal Albert Hall (Deluxe Anniversary Edition)',
	longJa: '千と千尋の神隠し　オリジナル・サウンドトラック　スタジオジブリ設立四十周年記念デラックス・エディション完全版'
};

/** @typedef {import('../../../src/lib/components/organisms/action-plan.ts').PageAction} PageAction */

/** @type {Omit<PageAction, 'onselect'>[]} */
const POOL = [
	{ id: 'like', label: 'Like', icon: 'heart' },
	{ id: 'queue', label: 'Add to queue', icon: 'list' },
	{ id: 'download', label: 'Download', icon: 'download', disabled: true },
	{ id: 'share', label: 'Share', icon: 'share' },
	{ id: 'monitor', label: 'Unmonitored' },
	{ id: 'open', label: 'Open in browser', icon: 'external', href: '#open' },
	{ id: 'edit', label: 'Edit metadata', icon: 'edit' },
	{ id: 'delete', label: 'Delete', icon: 'trash', danger: true }
];

/** @param {number} count @param {string[]} log @returns {PageAction[]} */
export function actions(count, log) {
	return POOL.slice(0, count).map((a) => ({ ...a, onselect: () => log.push(a.id) }));
}

/** @param {string[]} log @returns {PageAction} */
export function primary(log) {
	return { id: 'play', label: 'Play', icon: 'play', onselect: () => log.push('play') };
}

export const TRACKS = ['Dude Looks Like a Lady', 'Overture', 'Ballet of the Spoons', 'Euphegenia', 'Finale'];

/** @type {{ name: string, title: string, artwork: boolean, secondary: number }[]} */
export const CASES = [
	{ name: 'short-0', title: TITLES.short, artwork: true, secondary: 0 },
	{ name: 'short-1', title: TITLES.short, artwork: true, secondary: 1 },
	{ name: 'short-3', title: TITLES.short, artwork: true, secondary: 3 },
	{ name: 'short-8', title: TITLES.short, artwork: true, secondary: 8 },
	{ name: 'long-en-8', title: TITLES.longEn, artwork: true, secondary: 8 },
	{ name: 'long-ja-8', title: TITLES.longJa, artwork: true, secondary: 8 },
	{ name: 'no-art-3', title: TITLES.short, artwork: false, secondary: 3 },
	{ name: 'no-art-long-ja-8', title: TITLES.longJa, artwork: false, secondary: 8 }
];

export const WIDTHS = [320, 390, 639, 640, 641, 1440];

/** Header width (rem) inside a PageShell at viewport `vw`, without a scrollbar. @param {number} vw */
export function headerWidth(vw) {
	const gutter = vw >= 1024 ? 32 : vw >= 640 ? 24 : 16;
	return (Math.min(vw, 56 * 16) - 2 * gutter) / 16;
}
