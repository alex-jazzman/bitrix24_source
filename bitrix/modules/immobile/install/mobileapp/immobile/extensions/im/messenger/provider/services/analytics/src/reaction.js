/**
 * @module im/messenger/provider/services/analytics/src/reaction
 */
jn.define('im/messenger/provider/services/analytics/src/reaction', (require, exports, module) => {
	const { Type } = require('type');
	const { AnalyticsEvent } = require('analytics');

	const { Analytics } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	/**
	 * @class Reactions
	 */
	class Reactions
	{
		constructor()
		{
			this.store = serviceLocator.get('core').getStore();
			this.logger = getLoggerWithContext('analytics-service', this);
		}

		/**
		 * @param {string|number} dialogId
		 * @param {string} source
		 */
		sendExpandReactionList(dialogId, source)
		{
			try
			{
				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (Type.isNil(dialog))
				{
					return;
				}

				const category = AnalyticsHelper.getCategoryByChat(dialog);
				const analytics = new AnalyticsEvent()
					.setTool(Analytics.Tool.im)
					.setCategory(category)
					.setEvent(Analytics.Event.expandReactionList)
					.setP1(AnalyticsHelper.getP1ByDialog(dialog));

				if (source === Analytics.SubSection.contextMenu)
				{
					analytics
						.setSection(Analytics.Section.chatWindow)
						.setSubSection(Analytics.SubSection.contextMenu)
					;
				}

				analytics.send();
			}
			catch (error)
			{
				this.logger.error('sendExpandReactionList error', error);
			}
		}
	}

	module.exports = { Reactions };
});
