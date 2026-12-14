export default {
	manifest: './manifest.mjs',
	out: '../../tmp/design-gate',
	themes: ['dark', 'light', 'highcontrast', 'sepia'],
	widths: '320..1440:8',
	lint: { paths: ['../../src', './views'] },
	cssdiff: { scale: 'site' }
};
