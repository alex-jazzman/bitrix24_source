/**
 * @module im/messenger/controller/sidebar-v2/user-actions/alerts
 */
jn.define('im/messenger/controller/sidebar-v2/user-actions/alerts', (require, exports, module) => {
	const {
		showLeaveChatAlert,
		showLeaveChannelAlert,
		showLeaveCollabAlert,
		showLeaveVibecodeAppAlert,

		showDeleteChatAlert,
		showDeleteChannelAlert,
		showDeleteCollabAlert,
	} = require('im/messenger/lib/ui/alert');
	const { ToastType } = require('im/messenger/lib/ui/notification');
	const { DialogHelper } = require('im/messenger/lib/helper');

	const { resolveSidebarType, SidebarType } = require('im/messenger/controller/sidebar-v2/factory');

	/**
	 * @param {string} dialogId
	 * @return {function}
	 */
	function resolveLeaveDialogConfirmFn(dialogId)
	{
		// an app chat opens the group chat sidebar, so only the dialog type tells it apart
		if (DialogHelper.createByDialogId(dialogId)?.isVibecodeApp)
		{
			return showLeaveVibecodeAppAlert;
		}

		const sidebarType = resolveSidebarType(dialogId);

		switch (sidebarType)
		{
			case SidebarType.channel:
				return showLeaveChannelAlert;

			case SidebarType.collab:
				return showLeaveCollabAlert;

			default:
				return showLeaveChatAlert;
		}
	}

	/**
	 * @param {string} dialogId
	 * @return {function}
	 */
	function resolveDeleteDialogConfirmFn(dialogId)
	{
		const sidebarType = resolveSidebarType(dialogId);

		switch (sidebarType)
		{
			case SidebarType.channel:
				return showDeleteChannelAlert;

			case SidebarType.collab:
				return showDeleteCollabAlert;

			default:
				return showDeleteChatAlert;
		}
	}

	/**
	 * @param {string} dialogId
	 * @return {string}
	 */
	function resolveDeleteDialogToastType(dialogId)
	{
		const sidebarType = resolveSidebarType(dialogId);

		switch (sidebarType)
		{
			case SidebarType.channel:
				return ToastType.deleteChannel;

			case SidebarType.collab:
				return ToastType.deleteCollab;

			default:
				return ToastType.deleteChat;
		}
	}

	module.exports = {
		resolveLeaveDialogConfirmFn,
		resolveDeleteDialogConfirmFn,
		resolveDeleteDialogToastType,
	};
});
