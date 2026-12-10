/**
 * @module im/messenger/provider/services/analytics/src/answer-repeat
 */
jn.define('im/messenger/provider/services/analytics/src/answer-repeat', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Analytics } = require('im/messenger/const');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	/**
	 * @class AnswerRepeatAnalytics
	 */
	class AnswerRepeatAnalytics
	{
		/**
		 * The shows already reported. One show per answer for the life of the application instance:
		 * the message comes back into sight on every scroll of the history.
		 *
		 * @type {Set<number>}
		 */
		#shownMessageIds = new Set();

		/**
		 * @param {DialogId} dialogId
		 * @param {number|string} messageId
		 */
		sendRegenerateShow({ dialogId, messageId })
		{
			if (this.#shownMessageIds.has(Number(messageId)))
			{
				return;
			}

			if (!this.#send(Analytics.Event.regenerateShow, { dialogId, messageId }))
			{
				return;
			}

			this.#shownMessageIds.add(Number(messageId));
		}

		/**
		 * The consumer asks this before doing any work of its own: the show is reported by the
		 * visibility of a message, and the same message becomes visible again on every scroll.
		 *
		 * @param {Array<number|string>} messageIds
		 * @return {Array<number|string>} those whose show has not been reported yet
		 */
		filterNotShownMessageIds(messageIds)
		{
			return messageIds.filter((messageId) => !this.#shownMessageIds.has(Number(messageId)));
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {number|string} messageId
		 */
		sendClickRegenerate({ dialogId, messageId })
		{
			this.#send(Analytics.Event.clickRegenerate, { dialogId, messageId });
		}

		/**
		 * @param {string} event
		 * @param {DialogId} dialogId
		 * @param {number|string} messageId
		 * @return {boolean} whether the event was sent
		 */
		#send(event, { dialogId, messageId })
		{
			/** @type {DialoguesModelState} */
			const dialogModel = DialogHelper.createByDialogId(dialogId)?.dialogModel;
			if (!dialogModel)
			{
				return false;
			}

			new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(AnalyticsHelper.getCategoryByChatType(dialogModel.type))
				.setEvent(event)
				.setSection(AnalyticsHelper.getSectionCode())
				.setP1(AnalyticsHelper.getP1ByDialog(dialogModel))
				.setP4(`messageId_${Number(messageId)}`)
				.setP5(AnalyticsHelper.getFormattedChatId(dialogModel.chatId))
				.send()
			;

			return true;
		}
	}

	module.exports = { AnswerRepeatAnalytics };
});
