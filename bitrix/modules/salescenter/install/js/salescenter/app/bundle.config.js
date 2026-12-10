module.exports = {
	input: './src/app.js',
	output: './dist/app.bundle.js',
	namespace: 'BX.Salescenter',
	cssImages: {
		type: 'inline',
		exclude: [
			'src/image/salescenter-explanation-userpic.webp',
			'src/image/salescenter-qr-popup-phone.webp',
			'src/image/salescenter-qr-popup-phone-2x.webp',
			'src/image/salescenter-qr-popup-phone-ru.webp',
			'src/image/salescenter-qr-popup-phone-ru-2x.webp',
			'src/image/salescener-popup-mobile-icon.svg',
			'src/image/empty-state.0df8a7255c367ba3.webp',
			'src/image/empty-state-2x.773f5f90fe56a928.webp',
		],
	},
};
