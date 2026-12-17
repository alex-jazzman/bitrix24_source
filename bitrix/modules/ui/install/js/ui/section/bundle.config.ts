export default {
	input: 'src/export.ts',
	output: 'dist/section.bundle.js',
	namespace: 'BX.UI',
	// ui.nested-switcher and ui.switcher-nested extend Section from Babel bundles.
	transformClasses: true,
};
