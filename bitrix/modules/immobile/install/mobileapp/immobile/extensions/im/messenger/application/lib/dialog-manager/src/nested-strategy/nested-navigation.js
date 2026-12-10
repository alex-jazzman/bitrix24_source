/**
 * @module im/messenger/application/lib/dialog-manager/src/nested-strategy/nested-navigation
 */
jn.define('im/messenger/application/lib/dialog-manager/src/nested-strategy/nested-navigation', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { BaseNestedStrategy } = require('im/messenger/application/lib/dialog-manager/src/nested-strategy/base');

	/**
	 * @class NestedNavigationStrategy
	 *
	 * Opens nested tab navigation for the parent chat before opening the nested dialog.
	 * Skips if nested navigation for this parent is already open.
	 */
	class NestedNavigationStrategy extends BaseNestedStrategy
	{
		/**
		 * The comment chat of a channel post is nested too — it has a parent — so the condition
		 * names the project case alone and leaves that chat to ChannelCommentsNestedStrategy.
		 *
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {boolean}
		 */
		shouldApply(dialogHelper, facts)
		{
			return facts.isProjectOrChildOfProject && !facts.isChannelComment;
		}

		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {Promise<void>}
		 */
		async execute(dialogHelper, facts)
		{
			const navigationManager = serviceLocator.get('navigation-manager');
			if (!navigationManager || !dialogHelper)
			{
				return;
			}

			const chatId = dialogHelper.isCollab ? dialogHelper.chatId : dialogHelper.parentChatId;

			if (navigationManager.isTopNestedNavigationForChat(chatId))
			{
				return;
			}

			await navigationManager.openNestedNavigation(chatId);
		}
	}

	module.exports = { NestedNavigationStrategy };
});
