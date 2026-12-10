/**
 * @module im/messenger/controller/dialog/lib/pin
 */
jn.define('im/messenger/controller/dialog/lib/pin', (require, exports, module) => {
	const { PinManager } = require('im/messenger/controller/dialog/lib/pin/manager');
	const { PinOrder } = require('im/messenger/controller/dialog/lib/pin/order');
	const { PinListSource, PinListItemAction } = require('im/messenger/controller/dialog/lib/pin/list-source');
	const { PinListCell } = require('im/messenger/controller/dialog/lib/pin/list-cell');
	const { PinListView } = require('im/messenger/controller/dialog/lib/pin/list-view');
	const { PinList } = require('im/messenger/controller/dialog/lib/pin/list');

	module.exports = { PinManager, PinOrder, PinListSource, PinListItemAction, PinListCell, PinListView, PinList };
});
