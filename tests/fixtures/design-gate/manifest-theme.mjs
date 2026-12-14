export default {
	vite: './vite.config.mjs',
	css: ['./app.css'],
	themes: ['light', 'dark', 'sepia'],
	baseTheme: 'light',
	entries: [{ id: 'album', view: './views/Album.svelte', fixture: './fixtures-album.js' }]
};
