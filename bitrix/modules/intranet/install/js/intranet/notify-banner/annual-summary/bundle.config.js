module.exports = {
	input: 'src/index.js',
	output: 'dist/annual-summary.bundle.js',
	namespace: 'BX.Intranet.NotifyBanner',
	browserslist: true,
	cssImages: {
		exclude: [
			'images/year-results-bg-chat.webp',
			'images/year-results-bg-pink-bell.webp',
			'images/year-results-bg-spiral.webp',
			'images/year-results-bg-start.webp',
			'images/year-results-logo-dark.webp',
			'images/year-results-logo-white.webp',
		],
		output: './annual-summary',
	},
};
