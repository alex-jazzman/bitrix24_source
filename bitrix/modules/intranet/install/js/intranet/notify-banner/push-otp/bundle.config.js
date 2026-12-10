module.exports = {
	input: 'src/push-otp.js',
	output: 'dist/push-otp.bundle.js',
	namespace: 'BX.Intranet.NotifyBanner',
	browserslist: true,
	cssImages: {
		exclude: [
			'images/person-key.webp',
			'images/person-key2x.webp',
		],
	},
};
