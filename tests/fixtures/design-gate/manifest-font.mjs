export default {
	vite: './vite.config.mjs',
	baseTheme: 'light',
	css: ['./app.css', './missing-font.css'],
	entries: [{ id: 'album', view: './views/Album.svelte', fixture: './fixtures-album.js' }]
};
