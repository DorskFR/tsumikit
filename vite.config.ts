import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const DEMO_EXAMPLE = /\/src\/demo\/(?!framework\/)([^/]+)\/([^/]+)\/[^/]+\.svelte(?:\?raw)?$/;

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter({ fallback: '404.html' }),
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` },
		}),
	],
	server: {
		watch: { ignored: ['**/tmp/**'] },
	},
	resolve: {
		alias: [
			{
				find: /^@dorsk\/tsumikit(?=\/|$)/,
				replacement: fileURLToPath(new URL('./src/lib', import.meta.url)),
			},
		],
	},
	build: {
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [
						{
							test: DEMO_EXAMPLE,
							name(id) {
								const m = DEMO_EXAMPLE.exec(id);
								return m ? `demo-${m[1]}-${m[2]}` : null;
							},
						},
					],
				},
			},
		},
	},
});
