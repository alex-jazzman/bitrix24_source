module.exports = {
	input: 'src/license-widget.js',
	output: 'dist/license-widget.bundle.js',
	namespace: 'BX.Intranet',
	browserslist: true,
	cssImages: {
		exclude: [
			'img/b24-license-widget_icon-partner-success-disconnect-popup.webp',
			'img/bitrix24-license-widget_success-discontinue-popup-bg.svg',
		],
	},
};
