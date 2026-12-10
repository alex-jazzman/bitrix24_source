/**
 * @module im/messenger/provider/services/analytics/message-pin
 */
jn.define('im/messenger/provider/services/analytics/message-pin', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Analytics } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	class MessagePin
	{
		constructor()
		{
			/**
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {number} chatId
		 * @param {boolean} isNestedSection
		 * @param {string} [pinType] one of Analytics.MessagePinType
		 */
		sendMessagePin({ dialogId, chatId, isNestedSection, pinType = Analytics.MessagePinType.common })
		{
			const chatData = this.store.getters['dialoguesModel/getById'](dialogId);

			if (!chatData)
			{
				return;
			}

			const pinsCounter = this.#getPinsCounter(chatId, pinType);
			const type = pinsCounter > 1 ? Analytics.Type.multiplePins : Analytics.Type.singlePin;
			const p3Value = `pinnedCount_${pinsCounter}`;
			const category = AnalyticsHelper.getCategoryByChat(chatData);
			const analyticsEvent = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(Analytics.Event.pinMessage)
				.setType(type)
				.setSection(Analytics.Section.chatWindow)
				.setSubSection(Analytics.SubSection.contextMenu)
				.setP1(AnalyticsHelper.getP1ByDialog(chatData))
				.setP2(this.#getPinTypeParam(pinType))
				.setP3(p3Value)
			;

			if (isNestedSection)
			{
				analyticsEvent.setElement(Analytics.Element.more);
			}

			analyticsEvent.send();
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {number} chatId
		 * @param {boolean} [isNestedSection]
		 * @param {boolean} [isContextMenu]
		 * @param {string} [pinType] one of Analytics.MessagePinType
		 */
		sendMessageUnpin({
			dialogId,
			chatId,
			isNestedSection = false,
			isContextMenu = false,
			pinType = Analytics.MessagePinType.common,
		})
		{
			const chatData = this.store.getters['dialoguesModel/getById'](dialogId);

			if (!chatData)
			{
				return;
			}

			const pinsCounter = this.#getPinsCounter(chatId, pinType);
			const type = pinsCounter ? Analytics.Type.selectedPin : Analytics.Type.singlePin;
			const category = AnalyticsHelper.getCategoryByChat(chatData);
			const analyticsEvent = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(Analytics.Event.unpinMessage)
				.setType(type)
				.setP1(AnalyticsHelper.getP1ByDialog(chatData))
				.setP2(this.#getPinTypeParam(pinType))
			;

			if (isNestedSection)
			{
				analyticsEvent.setElement(Analytics.Element.more);
			}

			if (isContextMenu)
			{
				analyticsEvent.setSection(Analytics.Section.chatWindow);
				analyticsEvent.setSubSection(Analytics.SubSection.contextMenu);
			}

			analyticsEvent.send();
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendPinListOpened({ dialogId })
		{
			const chatData = this.store.getters['dialoguesModel/getById'](dialogId);

			if (!chatData)
			{
				return;
			}

			const category = AnalyticsHelper.getCategoryByChat(chatData);
			const analyticsEvent = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(Analytics.Event.openPinList)
				.setP1(AnalyticsHelper.getP1ByDialog(chatData))
			;

			analyticsEvent.send();
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {string} [pinType] one of Analytics.MessagePinType
		 */
		sendPinnedMessageLimitException({ dialogId, pinType = Analytics.MessagePinType.common })
		{
			const chatData = this.store.getters['dialoguesModel/getById'](dialogId);

			if (!chatData)
			{
				return;
			}

			const category = AnalyticsHelper.getCategoryByChat(chatData);
			const analyticsEvent = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(Analytics.Event.pinnedMessageLimitException)
				.setP1(AnalyticsHelper.getP1ByDialog(chatData))
				.setP2(this.#getPinTypeParam(pinType))
			;

			analyticsEvent.send();
		}

		/**
		 * @param {string} pinType
		 * @return {string}
		 */
		#getPinTypeParam(pinType)
		{
			return `pinType_${pinType}`;
		}

		/**
		 * The count belongs to the kind the event is about: a personal mark is counted against the
		 * personal collection, not the shared one.
		 *
		 * @param {number} chatId
		 * @param {string} pinType
		 * @return {number}
		 */
		#getPinsCounter(chatId, pinType)
		{
			const getterName = pinType === Analytics.MessagePinType.personal
				? 'messagesModel/personalPinModel/getPinsCounter'
				: 'messagesModel/pinModel/getPinsCounter'
			;

			return this.store.getters[getterName](chatId);
		}
	}

	module.exports = { MessagePin };
});
