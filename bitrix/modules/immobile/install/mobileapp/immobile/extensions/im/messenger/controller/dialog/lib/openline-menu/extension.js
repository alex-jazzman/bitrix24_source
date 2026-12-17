/**
 * @module im/messenger/controller/dialog/lib/openline-menu
 */
jn.define('im/messenger/controller/dialog/lib/openline-menu', (require, exports, module) => {
	const {
		OpenlineHeaderMenu,
		OpenlineHeaderMenuSections,
		OpenlineHeaderMenuIcon,
	} = require('im/messenger/controller/dialog/lib/openline-menu/src/items');
	const { OpenlineHeaderMenuController } = require('im/messenger/controller/dialog/lib/openline-menu/src/controller');
	const {
		OpenlineTransferLinesLoader,
		OPENLINE_TRANSFER_LINES_WAIT_MS,
	} = require('im/messenger/controller/dialog/lib/openline-menu/src/lines-loader');

	module.exports = {
		OpenlineHeaderMenu,
		OpenlineHeaderMenuController,
		OpenlineHeaderMenuSections,
		OpenlineHeaderMenuIcon,
		OpenlineTransferLinesLoader,
		OPENLINE_TRANSFER_LINES_WAIT_MS,
	};
});
