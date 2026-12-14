export default {
	vite: './vite.config.mjs',
	baseTheme: 'light',
	css: ['./app.css'],
	entries: [
		{ id: 'album', view: './views/Album.svelte', fixture: './fixtures-album.js', expect: [{ selector: 'h1', count: 1 }, { selector: 'ul > li', count: 3 }] },
		{ id: 'single', view: './views/Album.svelte', fixture: './fixtures-single.js', viewports: ['phone'] }
	]
};
