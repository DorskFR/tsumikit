export default {
	vite: './vite.config.mjs',
	baseTheme: 'dark',
	css: ['../../../src/lib/styles/tokens.css', '../../../src/lib/styles/themes.css', '../../../src/lib/styles/reset.css'],
	entries: [
		{ id: 'dot-glow', view: './views-gate/DataDot.svelte' },
		{ id: 'dot-literal-shadow', view: './views-gate/DataDot.svelte', props: { shadow: '0 0 7px 3px #123457' } }
	]
};
