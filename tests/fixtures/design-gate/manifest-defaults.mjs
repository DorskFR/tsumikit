export default {
	vite: './vite.config.mjs',
	baseTheme: 'light',
	css: ['./app.css'],
	entries: [
		{ id: 'composite', view: './views-gate/Composite.svelte' },
		{ id: 'labels', view: './views-gate/Labels.svelte' },
		{ id: 'modal-sheet', view: './views-gate/ModalSheet.svelte', openDialogs: true },
		{ id: 'own-open-dialog', view: './views-gate/ModalSheet.svelte', props: { own: true } },
		{ id: 'shell-dialog', view: './views-gate/ShellDialog.svelte', openDialogs: true }
	]
};
