export default {
	vite: './vite.logging.config.mjs',
	baseTheme: 'light',
	css: ['./app.css'],
	entries: [{ id: 'album', view: './views/Album.svelte', fixture: './fixtures-logs.js' }]
};
