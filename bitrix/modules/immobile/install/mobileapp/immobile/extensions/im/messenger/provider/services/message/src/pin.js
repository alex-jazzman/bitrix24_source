/**
 * @module im/messenger/provider/services/message/pin
 */
jn.define('im/messenger/provider/services/message/pin', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RestMethod } = require('im/messenger/const');
	const { runAction } = require('im/messenger/lib/rest');
	const { Logger } = require('im/messenger/lib/logger');
	const { MessengerParams } = require('im/messenger/lib/params');

	/**
	 * @class PinService
	 */
	class PinService
	{
		constructor({ chatId })
		{
			this.chatId = chatId;
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<boolean>} false when the message is already pinned and nothing was requested
		 * @throws {Array<RunActionError>} the server refusal, after the optimistic pin is rolled back
		 */
		async pinMessage(messageId)
		{
			if (this.store.getters['messagesModel/pinModel/isPinned'](messageId))
			{
				Logger.warn(`PinService.pinMessage message with id ${messageId} has already been pinned`);

				return false;
			}

			const messageModel = this.store.getters['messagesModel/getById'](messageId);

			/** @type {PinSetPayload} */
			const pinSetPayload = {
				pin: {
					id: null,
					messageId,
					chatId: messageModel.chatId,
					authorId: MessengerParams.getUserId(),
					dateCreate: new Date(),
				},
				messages: [messageModel],
			};

			this.store.dispatch('messagesModel/pinModel/set', pinSetPayload)
				.catch((error) => {
					Logger.error('PinService.pinMessage local pin error', error);
				})
			;

			try
			{
				await runAction(RestMethod.imV2ChatMessagePin, {
					data: {
						id: messageId,
					},
				});
			}
			catch (errors)
			{
				Logger.error('PinService.pinMessage server pin error', errors);

				this.store.dispatch('messagesModel/pinModel/delete', {
					chatId: this.chatId,
					messageId,
				});

				throw errors;
			}

			return true;
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<boolean>} false when the message is not pinned and nothing was requested
		 * @throws {Array<RunActionError>} the server refusal, after the removed pin is restored
		 */
		async unpinMessage(messageId)
		{
			if (!this.store.getters['messagesModel/pinModel/isPinned'](messageId))
			{
				Logger.warn(`PinService.unpinMessage message with id ${messageId} is not pinned`);

				return false;
			}

			const pinModel = this.store.getters['messagesModel/pinModel/getPin'](this.chatId, messageId);

			this.store.dispatch('messagesModel/pinModel/delete', {
				chatId: this.chatId,
				messageId,
			})
				.catch((error) => {
					Logger.error('PinService.unpinMessage local pin error', error);
				})
			;

			try
			{
				await runAction(RestMethod.imV2ChatMessageUnpin, {
					data: {
						id: messageId,
					},
				});
			}
			catch (errors)
			{
				Logger.error('PinService.unpinMessage server pin error', errors);

				this.store.dispatch('messagesModel/pinModel/set', {
					pin: pinModel,
					messages: [pinModel.message],
				});

				throw errors;
			}

			return true;
		}
	}

	module.exports = { PinService };
});
