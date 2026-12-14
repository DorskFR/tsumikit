export default {
	manifest: './manifest.mjs',
	out: '../../tmp/design-gate',
	themes: ['dark', 'light', 'highcontrast', 'sepia'],
	lint: { paths: ['../../src/lib', '../../src/demo', '../../src/routes', './views'], config: '../../tsumikit-lint.config.json' },
	cssdiff: { scale: 'site', fontDirs: ['/usr/share/fonts/truetype/dejavu'], allowShowcase: true }
};
