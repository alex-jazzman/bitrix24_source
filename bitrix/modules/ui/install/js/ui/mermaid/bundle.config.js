module.exports = {
	input: 'src/mermaid.js',
	output: 'dist/mermaid.bundle.js',
	namespace: 'BX.UI.Mermaid',
	browserslist: true,
	// The map of the vendored library is ~20 MB and maps to a minified pre-bundle anyway.
	sourceMaps: false,
	plugins: {
		resolve: true,
	},
};
