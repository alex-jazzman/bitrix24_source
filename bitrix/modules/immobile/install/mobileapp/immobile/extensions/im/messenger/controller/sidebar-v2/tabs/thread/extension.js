/**
 * @module im/messenger/controller/sidebar-v2/tabs/thread
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/thread', (require, exports, module) => {
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Loc: SidebarLoc } = require('im/messenger/controller/sidebar-v2/loc');
	const { SidebarBaseTab } = require('im/messenger/controller/sidebar-v2/tabs/base');
	const { SidebarThreadTabContent } = require('im/messenger/controller/sidebar-v2/tabs/thread/src/content');
	const {
		SidebarThreadListService,
	} = require('im/messenger/controller/sidebar-v2/services/thread-list-service');

	class SidebarThreadTab extends SidebarBaseTab
	{
		/**
		 * The one place that decides whether a sidebar gets the tab. The answer is the server
		 * predicate behind the flag and not the kind of the sidebar, so the client keeps no list of
		 * thread capable types; the channel family is out of it by the predicate itself, and the
		 * sidebar of a thread never asks.
		 *
		 * @param {SidebarTabProps} props
		 * @return {SidebarThreadTab[]} empty when the chat hosts no threads
		 */
		static createForChat(props)
		{
			const dialogHelper = DialogHelper.createByDialogId(props.dialogId);

			return dialogHelper?.hostsThreads ? [new SidebarThreadTab(props)] : [];
		}

		getId()
		{
			return 'threads';
		}

		getTitle()
		{
			return SidebarLoc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_TABS_THREADS_TITLE');
		}

		createDataProvider()
		{
			return new SidebarThreadListService({ dialogId: this.dialogId });
		}

		getView()
		{
			return (props = {}) => new SidebarThreadTabContent({
				chatId: this.dialogData?.chatId,
				dataProvider: this.getDataProvider(),
				...props,
			});
		}
	}

	module.exports = { SidebarThreadTab };
});
