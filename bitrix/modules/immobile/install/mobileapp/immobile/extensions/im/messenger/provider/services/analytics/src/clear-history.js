/**
 * @module im/messenger/provider/services/analytics/src/clear-history
 */
jn.define('im/messenger/provider/services/analytics/src/clear-history', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Analytics } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	/**
	 * @class ClearHistoryAnalytics
	 */
	class ClearHistoryAnalytics
	{
		constructor()
		{
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendTapToClearHistory(dialogId)
		{
			/** @type {DialoguesModelState} */
			const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
			if (!dialog)
			{
				return;
			}

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(AnalyticsHelper.getCategoryByChatType(dialog.type))
				.setEvent(Analytics.Event.clickClearChatHistory)
				.setSection(Analytics.Section.chatSidebar)
				.setSubSection(Analytics.SubSection.contextMenu)
				.setP1(AnalyticsHelper.getP1ByDialog(dialog))
				.setP5(AnalyticsHelper.getFormattedChatId(dialog.chatId))
			;

			const dialogHelper = DialogHelper.createByDialogId(dialogId);
			if (dialogHelper?.isCollab)
			{
				analytics.setP4(AnalyticsHelper.getFormattedCollabIdByDialogId(dialogId));
			}

			if (dialogHelper?.isChannelOrComment)
			{
				analytics.setP4(AnalyticsHelper.getFormattedParentChatId(dialog.parentChatId));
			}

			if (dialogHelper?.isCopilot)
			{
				const copilotMainRole = this.store.getters['dialoguesModel/copilotModel/getMainRoleByDialogId'](dialogId);
				if (copilotMainRole)
				{
					analytics.setP4(AnalyticsHelper.getCopilotRole(copilotMainRole.code));
				}
			}

			analytics.send();
		}
	}

	module.exports = { ClearHistoryAnalytics };
});
