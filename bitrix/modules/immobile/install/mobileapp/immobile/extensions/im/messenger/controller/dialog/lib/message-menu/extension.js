/**
 * @module im/messenger/controller/dialog/lib/message-menu
 */
jn.define('im/messenger/controller/dialog/lib/message-menu', (require, exports, module) => {
	const { MessageMenuController } = require('im/messenger/controller/dialog/lib/message-menu/controller');
	const { DialogMessageContextMenu } = require('im/messenger/controller/dialog/lib/message-menu/src/context/default');
	const { CopilotMessageContextMenu } = require('im/messenger/controller/dialog/lib/message-menu/src/context/copilot');
	const { AiAssistantMessageContextMenu } = require('im/messenger/controller/dialog/lib/message-menu/src/context/ai-assistant');
	const MenuActions = require('im/messenger/controller/dialog/lib/message-menu/src/action');
	const MenuSection = require('im/messenger/controller/dialog/lib/message-menu/src/section');
	const { MessageMenuActionHelper } = require('im/messenger/controller/dialog/lib/message-menu/src/message-action-helper');
	const { fileSaver } = require('im/messenger/controller/dialog/lib/message-menu/src/saver/file-saver');
	const { diskSaver } = require('im/messenger/controller/dialog/lib/message-menu/src/saver/disk-saver');
	const { showGalleryAccessAlert } = require(
		'im/messenger/controller/dialog/lib/message-menu/src/saver/save-toast',
	);

	module.exports = {
		MessageMenuController,
		MessageMenuActionHelper,
		fileSaver,
		diskSaver,
		showGalleryAccessAlert,
		DialogMessageContextMenu,
		CopilotMessageContextMenu,
		AiAssistantMessageContextMenu,
		MenuActions,
		MenuSection,
	};
});
