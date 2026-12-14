export default {
	vite: './vite.config.mjs',
	baseTheme: 'light',
	css: ['./app.css'],
	entries: [
		{ id: 'data-marked', view: './views-gate/DataColour.svelte' },
		{ id: 'data-unmarked', view: './views-gate/DataColour.svelte', props: { mark: '' } },
		{ id: 'data-chrome', view: './views-gate/DataColour.svelte', props: { chrome: true } }
	]
};
