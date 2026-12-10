/**
 * @module im/messenger/provider/services/message/personal-pin
 */
jn.define('im/messenger/provider/services/message/personal-pin', (require, exports, module) => {
	const { Type } = require('type');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ErrorType, RestMethod } = require('im/messenger/const');
	const { runAction } = require('im/messenger/lib/rest');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('message-service--personal-pin');

	/**
	 * @class PersonalPinService
	 */
	class PersonalPinService
	{
		constructor({ chatId })
		{
			this.chatId = chatId;
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * The operation has no permission prefilter (CONTRACT-API-01): the personal mark is available
		 * everywhere the message is visible, channels the user may not write to included.
		 *
		 * @param {number} messageId
		 * @return {Promise<boolean>} false when the mark is already set and nothing was requested
		 * @throws {Array<RunActionError>} the server refusal, after the optimistic mark is rolled back
		 */
		async pinMessage(messageId)
		{
			if (this.store.getters['messagesModel/personalPinModel/isPersonallyPinned'](messageId))
			{
				logger.warn(`PersonalPinService.pinMessage message with id ${messageId} has already been pinned`);

				return false;
			}

			const messageModel = this.store.getters['messagesModel/getById'](messageId);

			/** @type {PersonalPinSetPayload} */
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

			this.store.dispatch('messagesModel/personalPinModel/set', pinSetPayload)
				.catch((error) => {
					logger.error('PersonalPinService.pinMessage local pin error', error);
				})
			;

			try
			{
				await runAction(RestMethod.imV2ChatMessagePinPersonal, {
					data: {
						messageId,
					},
				});
			}
			catch (errors)
			{
				logger.error('PersonalPinService.pinMessage server pin error', errors);

				// The mark the server already holds is not a refusal: rolling back here would hide a
				// mark that exists, so the optimistic record stays and waits for the addressed event.
				if (this.#hasErrorCode(errors, ErrorType.pin.personalAlreadySet))
				{
					return true;
				}

				this.#rollbackPin(messageId);

				throw errors;
			}

			return true;
		}

		/**
		 * Removal is idempotent (CONTRACT-API-02): the server answers a missing mark with a success,
		 * and a mark missing from the model does not reach the server at all.
		 *
		 * @param {number} messageId
		 * @return {Promise<boolean>} false when there is no mark to remove
		 * @throws {Array<RunActionError>} the server refusal, after the removed mark is restored
		 */
		async unpinMessage(messageId)
		{
			if (!this.store.getters['messagesModel/personalPinModel/isPersonallyPinned'](messageId))
			{
				logger.warn(`PersonalPinService.unpinMessage message with id ${messageId} is not pinned`);

				return false;
			}

			const pinModel = this.store.getters['messagesModel/personalPinModel/getPin'](this.chatId, messageId);

			this.store.dispatch('messagesModel/personalPinModel/delete', {
				chatId: this.chatId,
				messageId,
			})
				.catch((error) => {
					logger.error('PersonalPinService.unpinMessage local pin error', error);
				})
			;

			try
			{
				await runAction(RestMethod.imV2ChatMessageUnpinPersonal, {
					data: {
						messageId,
					},
				});
			}
			catch (errors)
			{
				logger.error('PersonalPinService.unpinMessage server pin error', errors);

				this.#rollbackUnpin(pinModel);

				throw errors;
			}

			return true;
		}

		/**
		 * @param {number} messageId
		 */
		#rollbackPin(messageId)
		{
			this.store.dispatch('messagesModel/personalPinModel/delete', {
				chatId: this.chatId,
				messageId,
			});
		}

		/**
		 * @param {PersonalPinModelState | null} pinModel
		 */
		#rollbackUnpin(pinModel)
		{
			if (!pinModel)
			{
				return;
			}

			this.store.dispatch('messagesModel/personalPinModel/set', {
				pin: pinModel,
				messages: [pinModel.message],
			});
		}

		/**
		 * @param {Array<RunActionError>} errors
		 * @param {string} code
		 * @return {boolean}
		 */
		#hasErrorCode(errors, code)
		{
			return Type.isArrayFilled(errors) && errors.some((error) => error.code === code);
		}
	}

	module.exports = { PersonalPinService };
});
