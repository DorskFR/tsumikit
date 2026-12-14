export default {
	manifest: './manifest.mjs',
	out: '../../tmp/design-gate',
	themes: ['light', 'dark'],
	widths: '320..1440:8',
	lint: { paths: ['./views'] },
	cssdiff: { scale: 'site' }
};
