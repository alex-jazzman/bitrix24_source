/**
 * @module im/messenger/provider/services/openline
 */
jn.define('im/messenger/provider/services/openline', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { OpenlineService } = require('im/messenger/provider/services/openline/src/service');
	const { OpenlineDialogResolver } = require('im/messenger/provider/services/openline/src/dialog-resolver');
	const { OpenlineChatFinalizer } = require('im/messenger/provider/services/openline/src/finalizer');
	const { OpenlineFinalizedChats } = require('im/messenger/provider/services/openline/src/finalized-chats');

	if (!serviceLocator.has('openline-service'))
	{
		serviceLocator.add('openline-service', new OpenlineService());
	}

	module.exports = {
		OpenlineService,
		OpenlineDialogResolver,
		OpenlineChatFinalizer,
		OpenlineFinalizedChats,
	};
});
