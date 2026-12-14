import { svelte } from '@sveltejs/vite-plugin-svelte';

const chatty = {
	name: 'chatty',
	configResolved() {
		console.log('[paraglide] Compiling messages into ./src/paraglide');
		process.stdout.write('[paraglide] Compilation complete\n');
	},
	transform(_code, id) {
		if (id.endsWith('.svelte')) console.info(`[chatty] transform ${id}`);
	}
};

export default { plugins: [chatty, svelte()], logLevel: 'info' };
