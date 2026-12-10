/**
 * @module call/imageFormat
 */
jn.define('call/imageFormat', (require, exports, module) => {
	const { getImageExtension } = require('call/imageFormat/src/image-format');

	function getImageUri(pngUri)
	{
		const platform = Application.getPlatform();
		const appVersion = platform === 'ios' ? Application.getAppVersion() : undefined;
		const extension = getImageExtension(platform, appVersion);

		return pngUri.replace(/\.png$/, `.${extension}`);
	}

	module.exports = {
		getImageUri,
		getImageExtension,
	};
});
