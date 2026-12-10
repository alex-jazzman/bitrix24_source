/**
 * @module im/messenger/provider/services/analytics/src/scheduled-message
 */
jn.define('im/messenger/provider/services/analytics/src/scheduled-message', (require, exports, module) => {
	const { Type } = require('type');
	const { AnalyticsEvent } = require('analytics');

	const { Analytics } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	/**
	 * @class ScheduledMessageAnalytics
	 */
	class ScheduledMessageAnalytics
	{
		constructor()
		{
			/** @private */
			this.logger = getLoggerWithContext('analytics-service', this);
		}

		/**
		 * @private
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * The tap on the entry point into planning. The event is one for every way in, and where the
		 * tap happened the caller alone knows: the input row of the chat is the default, and the
		 * section names itself.
		 *
		 * @param {DialogId} dialogId
		 * @param {string} [section] - one of the Analytics.Section values
		 * @param {string} [subSection] - one of the Analytics.SubSection values
		 */
		sendClickSendLater(
			dialogId,
			section = Analytics.Section.chatTextarea,
			subSection = Analytics.SubSection.contextMenu,
		)
		{
			try
			{
				/** @type {DialoguesModelState} */
				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (!dialog)
				{
					return;
				}

				new AnalyticsEvent()
					.setTool(Analytics.Tool.im)
					.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
					.setEvent(Analytics.Event.clickSendLater)
					.setSection(section)
					.setSubSection(subSection)
					.setP1(AnalyticsHelper.getP1ByDialog(dialog))
					.setP2(AnalyticsHelper.getP2ByUserType())
					.send()
				;
			}
			catch (error)
			{
				this.logger.error('sendClickSendLater error', error);
			}
		}

		/**
		 * The opening of the scheduled messages section of a chat. There is no sub section here:
		 * the section is reached from one place only.
		 *
		 * @param {DialogId} dialogId
		 */
		sendViewScheduled(dialogId)
		{
			try
			{
				/** @type {DialoguesModelState} */
				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (!dialog)
				{
					return;
				}

				new AnalyticsEvent()
					.setTool(Analytics.Tool.im)
					.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
					.setEvent(Analytics.Event.viewScheduled)
					.setSection(Analytics.Section.scheduledMessages)
					.setP1(AnalyticsHelper.getP1ByDialog(dialog))
					.setP2(AnalyticsHelper.getP2ByUserType())
					.send()
				;
			}
			catch (error)
			{
				this.logger.error('sendViewScheduled error', error);
			}
		}

		/**
		 * Publishing a record right away. The event carries the outcome of the operation, so it is
		 * sent by the answer of the server and not by the choice of the item.
		 *
		 * @param {DialogId} dialogId
		 * @param {ScheduledMessageSectionOperationOutcome} outcome
		 */
		sendScheduledNow(dialogId, outcome)
		{
			this.#sendMenuEvent(dialogId, Analytics.Event.sendScheduledNow, this.#getStatus(outcome));
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendScheduledClickChangeTime(dialogId)
		{
			this.#sendMenuEvent(dialogId, Analytics.Event.clickChangeTime);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendScheduledClickCopy(dialogId)
		{
			this.#sendMenuEvent(dialogId, Analytics.Event.clickCopy);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendScheduledClickDelete(dialogId)
		{
			this.#sendMenuEvent(dialogId, Analytics.Event.clickDelete);
		}

		/**
		 * Every item of the menu of a record reports the same way and differs by the event alone.
		 * Only publishing right away has an outcome to tell about, so the status is left out of the
		 * rest: an item without a status column of the markup must not invent one.
		 *
		 * @param {DialogId} dialogId
		 * @param {string} event
		 * @param {string|null} [status]
		 */
		#sendMenuEvent(dialogId, event, status = null)
		{
			try
			{
				/** @type {DialoguesModelState} */
				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (!dialog)
				{
					return;
				}

				const analytics = new AnalyticsEvent()
					.setTool(Analytics.Tool.im)
					.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
					.setEvent(event)
					.setSection(Analytics.Section.scheduledMessages)
					.setSubSection(Analytics.SubSection.scheduledContextMenu)
					.setP1(AnalyticsHelper.getP1ByDialog(dialog))
					.setP2(AnalyticsHelper.getP2ByUserType())
				;

				if (status)
				{
					analytics.setStatus(status);
				}

				analytics.send();
			}
			catch (error)
			{
				this.logger.error('sendMenuEvent error', event, error);
			}
		}

		/**
		 * The markup knows a success and a failure by the code of the contract. A refusal the server
		 * named no code for stays the bare failure, the way the web reports it.
		 *
		 * @param {ScheduledMessageSectionOperationOutcome} outcome
		 * @return {string}
		 */
		#getStatus(outcome)
		{
			if (outcome?.done)
			{
				return Analytics.Status.success;
			}

			return Type.isStringFilled(outcome?.errorCode)
				? `${Analytics.Status.error}_${outcome.errorCode}`
				: Analytics.Status.error;
		}
	}

	module.exports = { ScheduledMessageAnalytics };
});
