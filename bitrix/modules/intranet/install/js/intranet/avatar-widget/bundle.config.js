module.exports = {
	input: 'src/avatar-widget.js',
	output: 'dist/avatar-widget.bundle.js',
	namespace: 'BX.Intranet',
	browserslist: true,
	cssImages: {
		exclude: [
			'images/annual-summary-arrow.webp',
			'images/annual-summary-arrow@2x.webp',
			'images/annual-summary-check.webp',
			'images/annual-summary-check@2x.webp',
			'images/annual-summary-spiral.webp',
			'images/annual-summary-spiral@2x.webp',
		],
		output: './avatar-widget',
	},
};
