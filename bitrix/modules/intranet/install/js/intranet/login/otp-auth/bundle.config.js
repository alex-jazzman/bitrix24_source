module.exports = {
	input: 'src/index.js',
	output: 'dist/otp.bundle.js',
	namespace: 'BX.Intranet.Login',
	browserslist: true,
	cssImages: {
		exclude: [
			'src/images/mobile-offlineX1.webp',
			'src/images/mobile-offlineX2.webp',
			'src/images/mobileX1.webp',
			'src/images/mobileX2.webp',
			'src/images/recoverAccessRequestSentX1.webp',
			'src/images/recoverAccessRequestSentX2.webp',
			'src/images/recoverAccessX1.webp',
			'src/images/recoverAccessX2.webp',
		],
	},
};
