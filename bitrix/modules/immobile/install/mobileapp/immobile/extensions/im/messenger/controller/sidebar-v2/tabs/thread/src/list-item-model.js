/**
 * @module im/messenger/controller/sidebar-v2/tabs/thread/src/list-item-model
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/thread/src/list-item-model', (require, exports, module) => {
	const { SidebarTabListItemModel } = require('im/messenger/controller/sidebar-v2/tabs/base');

	/**
	 * A thread row is identified by the chat of the thread: the cell of the list has no id of its
	 * own, and the chat is what the row opens and what its counter is addressed by.
	 *
	 * @class ThreadListItemModel
	 */
	class ThreadListItemModel extends SidebarTabListItemModel
	{
		/**
		 * @return {number}
		 */
		getId()
		{
			return this.data.chatId;
		}
	}

	module.exports = { ThreadListItemModel };
});
