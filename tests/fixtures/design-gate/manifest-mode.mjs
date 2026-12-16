export default {
	vite: './vite.config.mjs',
	css: ['./app-mode.css'],
	themes: ['light', 'dark', 'paper', 'linen'],
	baseTheme: 'dark',
	modes: { linen: 'light' },
	entries: [
		{ id: 'chip', view: './views/ModeChip.svelte', viewports: ['phone'] },
		{ id: 'unknown', view: './views/ModeChip.svelte', themes: ['mystery'], viewports: ['phone'] }
	]
};
