/**
 * @module im/messenger/assets/icon/src/messenger-icon-loader
 */
jn.define('im/messenger/assets/icon/src/messenger-icon-loader', (require, exports, module) => {
	const { IconType, MessengerIconRegistry } = require('im/messenger/assets/icon/src/messenger-icon-registry');

	class MessengerIconLoader
	{
		static getImages()
		{
			return Object.values(IconType).map((type) => {
				const webpUri = MessengerIconRegistry.getWebpUri(type);
				const pngUri = MessengerIconRegistry.getFallbackUri(type);

				return {
					uri: webpUri ?? pngUri,
					fallbackUri: webpUri ? pngUri : undefined,
				};
			});
		}
	}

	module.exports = { MessengerIconLoader };
});
