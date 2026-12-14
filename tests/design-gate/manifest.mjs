const demo = '../../src/demo';

export default {
	vite: '../../vite.config.ts',
	css: ['../../src/lib/styles/app.css'],
	baseTheme: 'dark',
	entries: [
		{
			id: 'album',
			view: './views/AlbumGood.svelte',
			fixture: './fixtures/album.js',
			expect: [{ selector: 'h1', count: 1 }, { selector: '.tracks li', count: 3 }]
		},
		{
			id: 'dialog',
			view: './views/DialogOpen.svelte',
			props: { name: 'Road trip' },
			openDialogs: true,
			expect: ['dialog[open]', { selector: '[data-tsu="Button"]', count: 2 }]
		},
		{
			id: 'form',
			view: `${demo}/molecules/Field/01-Overview.svelte`,
			expect: ['label', 'input']
		},
		{
			id: 'table',
			view: `${demo}/organisms/DataTable/01-Overview.svelte`,
			expect: ['table', 'tbody tr']
		},
		{
			id: 'callout',
			view: `${demo}/molecules/Callout/01-Overview.svelte`,
			state: 'showcase',
			viewports: ['phone']
		}
	]
};
