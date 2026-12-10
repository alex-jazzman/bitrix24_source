/**
 * @module im/messenger/provider/services/analytics/src/thread-actions
 */
jn.define('im/messenger/provider/services/analytics/src/thread-actions', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');

	const { Analytics } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	/**
	 * The taps a thread offers: the item that starts a discussion, the entry into the list of them
	 * and the items of the menu of the thread itself. All of them are gestures and nothing the server
	 * ever learns about, so none of them is sent twice from the two sides.
	 *
	 * The chat the label speaks about differs by the surface. Creating a thread and opening the list
	 * are actions of the parent chat - the thread of the first one has no chat yet - and they name the
	 * type of that parent. Everything reached from inside a thread names the thread, whose type is
	 * `comment` in every such row, while the category still comes off the parent.
	 *
	 * Two of the menu items carry events older than threads - "view later" and "copy link" - and are
	 * told apart from their earlier surface by the sub section alone.
	 *
	 * @class ThreadActionsAnalytics
	 */
	class ThreadActionsAnalytics
	{
		constructor()
		{
			this.logger = getLoggerWithContext('analytics-service', this);
		}

		/**
		 * @desc The item of the message context menu that starts a discussion, reported only where a
		 *       thread is actually created and not where an existing one is merely followed.
		 * @param {DialogId} dialogId of the parent chat
		 */
		sendClickCreateThread(dialogId)
		{
			try
			{
				this.#sendParentChatEvent({
					dialogId,
					event: Analytics.Event.clickCreateThread,
					section: Analytics.Section.chatWindow,
					subSection: Analytics.SubSection.contextMenu,
				});
			}
			catch (error)
			{
				this.logger.error('ThreadActionsAnalytics.sendClickCreateThread error', error);
			}
		}

		/**
		 * @param {DialogId} dialogId of the parent chat the list of threads belongs to
		 */
		sendOpenThreadList(dialogId)
		{
			try
			{
				this.#sendParentChatEvent({
					dialogId,
					event: Analytics.Event.openThreadList,
					section: Analytics.Section.chatSidebar,
				});
			}
			catch (error)
			{
				this.logger.error('ThreadActionsAnalytics.sendOpenThreadList error', error);
			}
		}

		/**
		 * @param {DialogId} dialogId of the thread chat
		 */
		sendCopyThreadId(dialogId)
		{
			try
			{
				this.#sendThreadEvent({
					dialogId,
					event: Analytics.Event.copyThreadId,
					subSection: Analytics.SubSection.threadContextMenu,
				});
			}
			catch (error)
			{
				this.logger.error('ThreadActionsAnalytics.sendCopyThreadId error', error);
			}
		}

		/**
		 * @desc The way out of a thread to the message it grew from, reported from the menu of the
		 *       thread alone. The same gesture sits in the context menu of a reply, and the web leaves
		 *       it unmarked there as well: the report sums this event with no filter on the sub
		 *       section, so a second surface would inflate the use of the thread menu.
		 * @param {DialogId} dialogId of the thread chat
		 */
		sendOpenSourceMessage(dialogId)
		{
			try
			{
				this.#sendThreadEvent({
					dialogId,
					event: Analytics.Event.openSourceMessage,
					subSection: Analytics.SubSection.threadContextMenu,
				});
			}
			catch (error)
			{
				this.logger.error('ThreadActionsAnalytics.sendOpenSourceMessage error', error);
			}
		}

		/**
		 * @desc "View later" asked of the thread as a whole, not of a single reply.
		 * @param {DialogId} dialogId of the thread chat
		 */
		sendSeeLaterThread(dialogId)
		{
			try
			{
				this.#sendThreadEvent({
					dialogId,
					event: Analytics.Event.seeLater,
					subSection: Analytics.SubSection.threadContextMenu,
				});
			}
			catch (error)
			{
				this.logger.error('ThreadActionsAnalytics.sendSeeLaterThread error', error);
			}
		}

		/**
		 * @desc The copied link addresses the thread and not the reply it was built from.
		 * @param {DialogId} dialogId of the thread chat
		 */
		sendCopyThreadLink(dialogId)
		{
			try
			{
				this.#sendThreadEvent({
					dialogId,
					event: Analytics.Event.copyLink,
					subSection: Analytics.SubSection.threadContextMenu,
				});
			}
			catch (error)
			{
				this.logger.error('ThreadActionsAnalytics.sendCopyThreadLink error', error);
			}
		}

		/**
		 * @param {DialogId} dialogId of the parent chat
		 * @param {string} event
		 * @param {string} section
		 * @param {string} [subSection]
		 */
		#sendParentChatEvent({ dialogId, event, section, subSection })
		{
			const dialog = this.#getDialog(dialogId);
			if (!dialog)
			{
				return;
			}

			new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
				.setEvent(event)
				.setSection(section)
				.setSubSection(subSection)
				.setP1(AnalyticsHelper.getP1ByDialog(dialog))
				.setP2(AnalyticsHelper.getP2ByUserType())
				.send()
			;
		}

		/**
		 * @param {DialogId} dialogId of the thread chat
		 * @param {string} event
		 * @param {string} subSection
		 */
		#sendThreadEvent({ dialogId, event, subSection })
		{
			const dialog = this.#getDialog(dialogId);
			if (!dialog)
			{
				return;
			}

			new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
				.setEvent(event)
				.setSection(Analytics.Section.chatWindow)
				.setSubSection(subSection)
				.setP1(AnalyticsHelper.getP1ByDialog(dialog))
				.send()
			;
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {?DialoguesModelState}
		 */
		#getDialog(dialogId)
		{
			return serviceLocator.get('core').getStore()
				.getters['dialoguesModel/getById'](dialogId)
			;
		}
	}

	module.exports = { ThreadActionsAnalytics };
});
