export default {
	input: 'src/index.ts',
	output: {
		js: 'dist/counterpanel.bundle.js',
		css: 'dist/counterpanel.bundle.css',
	},
	namespace: 'BX.UI',
	browserslist: true,
	transformClasses: true,
};
