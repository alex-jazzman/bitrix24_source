module.exports = {
	input: 'src/index.js',
	output: 'dist/connect-popup.bundle.js',
	namespace: 'BX.Intranet.PushOtp',
	browserslist: true,
	cssImages: {
		exclude: [
			'src/view/images/final-graphic.jpg',
			'src/view/images/phone-screen.webp',
		],
	},
};
