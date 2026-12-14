export default {
	vite: './vite.config.mjs',
	baseTheme: 'light',
	css: ['./app.css'],
	entries: [
		{ id: 'rail-and-nav', view: './views-gate/ActionRows.svelte' },
		{ id: 'button-rows', view: './views-gate/ButtonRows.svelte' }
	]
};
