/**
 * @module im/messenger/assets/icon/src/messenger-icon
 */
jn.define('im/messenger/assets/icon/src/messenger-icon', (require, exports, module) => {
	const { backgroundCache } = require('im/messenger/lib/background-cache');
	const { IconType, MessengerIconRegistry } = require('im/messenger/assets/icon/src/messenger-icon-registry');

	class MessengerIcon
	{
		static getByType(type)
		{
			return MessengerIconRegistry.resolveUri(type, (uri) => backgroundCache.isImageReady(uri));
		}
	}

	module.exports = { MessengerIcon, IconType };
});
