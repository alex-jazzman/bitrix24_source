module.exports = {
	input: './src/index.ts',
	output: './dist/viewer.bundle.js',
	namespace: 'BX.UI.Viewer',
	adjustConfigPhp: true,
	browserslist: true,
	// Consumers inherit the base classes through Item.apply(this, arguments) and Controller.apply(this, arguments),
	// so they stay functions; the item types and InlineController are inherited with extends
	transformClasses: ['Item', 'Controller'],
};