module.exports = {
	input: 'src/index.ts',
	output: {
		js: 'dist/ui.buttons.bundle.js',
		css: 'dist/ui.buttons.bundle.css',
	},
	namespace: 'BX.UI',
	cssImages: {
		type: 'inline',
	},
	browserslist: true,
	transformClasses: true,
};
