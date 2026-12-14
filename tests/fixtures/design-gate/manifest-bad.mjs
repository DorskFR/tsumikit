export default {
	vite: './vite.config.mjs',
	baseTheme: 'light',
	css: ['./app.css'],
	entries: [
		{ id: 'empty', view: './views/Empty.svelte' },
		{ id: 'missing-asset', view: './views/MissingAsset.svelte' },
		{ id: 'remote-asset', view: './views/RemoteAsset.svelte' },
		{ id: 'busy', view: './views/Busy.svelte' },
		{ id: 'busy-loading', view: './views/Busy.svelte', state: 'loading' },
		{ id: 'no-heading', view: './views/Album.svelte', fixture: './fixtures-album.js', expect: ['h2'] },
		{ id: 'wrong-count', view: './views/Album.svelte', fixture: './fixtures-album.js', expect: [{ selector: 'li', count: 5 }] },
		{ id: 'throws', view: './views/Throws.svelte' },
		{ id: 'later', view: './views/Album.svelte', fixture: './fixtures-album.js', skip: 'waiting on data' }
	]
};
