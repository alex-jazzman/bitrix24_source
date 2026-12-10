module.exports = {
	input: 'src/helper-notification.js',
	output: 'dist/helper-notification.bundle.js',
	namespace: 'BX.Intranet',
	browserslist: true,
	transformClasses: true,
	cssImages: {
		exclude: [
			'src/image/helper-notification-background.webp',
			'src/image/helper-notification-background@2x.webp',
		],
	},
};
