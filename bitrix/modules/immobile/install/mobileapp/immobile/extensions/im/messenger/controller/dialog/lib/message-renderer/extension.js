/* eslint-disable flowtype/require-return-type */
/* eslint-disable no-await-in-loop */
/* eslint-disable promise/no-nesting */

/**
 * @module im/messenger/controller/dialog/lib/message-renderer
 */
jn.define('im/messenger/controller/dialog/lib/message-renderer', (require, exports, module) => {
	const { Type } = require('type');
	const { clone, isEqual } = require('utils/object');
	const { Uuid } = require('utils/uuid');
	const { PerfPoint } = require('debug/prism');

	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { MessageIdType, MessageType, DialogType, MessageComponent, BotCode } = require('im/messenger/const');
	const { DialogHelper, MessageHelper } = require('im/messenger/lib/helper');
	const { CopilotManager } = require('im/messenger/lib/copilot');
	const { Analytics } = require('im/messenger/const');
	const { AnalyticsEvent } = require('analytics');

	const {
		Message,
		DateSeparatorMessage,
		UnreadSeparatorMessage,
		MarkedSeparatorMessage,
	} = require('im/messenger/lib/element/dialog');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('dialog--message-renderer');

	// The upper bound of holding the thinking bubble of a repeat, milliseconds. Only a guarantee
	// against holding it forever: the deletion of the former answer normally arrives in a second.
	const REPEATED_TURN_HOLD_TIMEOUT = 5000;

	/**
	 * @class MessageRenderer
	 */
	class MessageRenderer
	{
		/** @type {number|null} */
		#repeatedTurnHoldTimeoutId = null;

		constructor({ chatId, dialogLocator, validateQuote })
		{
			/** @type {DialogLocator} */
			this.dialogLocator = dialogLocator;

			// Injects the reply-quote synthetic block into a message text (Dialog.validateQuote).
			// Needed wherever a message is redrawn straight from the raw store model, which lacks
			// that block; see prepareStoreMessageForRender.
			this.validateQuote = Type.isFunction(validateQuote) ? validateQuote : (message) => message;

			/** @type {DialogView} */
			this.view = this.dialogLocator.get('view');
			this.dialogId = this.dialogLocator.get('dialogId');
			this.chatId = chatId;

			this.store = serviceLocator.get('core').getStore();
			this.currentUserId = serviceLocator.get('core').getUserId();

			this.resetState();
		}

		resetState()
		{
			/** @type {Array<MessagesModelState>} */
			this.messageList = [];
			/** @type {Record<number || string, Message>} */
			this.viewMessageCollection = {};
			this.messageIdCollection = new Set();
			/** @type {Array<string>} */
			this.messageIdsStack = [];
			this.unreadSeparatorAdded = false;
			this.markedSeparatorAdded = false;
			this.markedSeparatorMessageId = 0;
			this.idAfterUnreadSeparatorMessage = '0';
			this.idBeforeUnreadSeparatorMessage = '0';
			/** @type {MessagesModelState} */
			this.afterUnreadSeparatorMessage = null;
			this.nextTickCallbackList = [];
			/** @type {Set<string>} */
			this.uploadingMessageCollection = new Set();
			this.renderQueuePromise = Promise.resolve();
			/** @type {string|null} */
			this.repeatedAnswerId = null;
			/** @type {Array<MessagesModelState>} */
			this.heldRepeatedTurnMessages = [];
			this.#clearRepeatedTurnHoldTimeout();
		}

		/**
		 * @description Adds a messageList to the rendering queue.
		 * Returns a promise that will resolve after rendering of messageList completes
		 *
		 * @param {Array<MessagesModelState>} messageList
		 * @param {string || null} sectionCodeToUpdate
		 */
		async render(messageList, sectionCodeToUpdate = null)
		{
			logger.log('MessageRenderer.render:', messageList);

			let resolveRender;
			let rejectRender;
			const renderPromise = new Promise((resolve, reject) => {
				resolveRender = resolve;
				rejectRender = reject;
			});

			this.renderQueuePromise = this.renderQueuePromise
				.then(() => {
					const renderInternalPromise = this.renderInternal(messageList, sectionCodeToUpdate);

					renderInternalPromise
						.then(() => {
							logger.log('MessageRenderer.renderInternal: complete', messageList);

							resolveRender();
						})
						.catch((error) => {
							logger.error('MessageRenderer.renderInternal: error', error);

							rejectRender();
						})
					;

					return renderInternalPromise;
				})
				.catch((error) => {
					logger.error('MessageRenderer.renderQueue error:', error);

					// eslint-disable-next-line promise/no-return-wrap
					return Promise.resolve();
				});

			await renderPromise;
		}

		/**
		 * @private
		 * @param {Array<MessagesModelState>} messageList
		 * @param {string || null} sectionCodeToUpdate
		 */
		async renderInternal(messageList, sectionCodeToUpdate = null)
		{
			logger.log('MessageRenderer.renderInternal messageList:', messageList);
			const messageListWithoutDuplicates = this.filterDuplicateMessages(messageList);

			if (sectionCodeToUpdate !== null)
			{
				const updateMessageList = messageListWithoutDuplicates
					.filter((message) => this.isMessageRendered(message.id))
				;
				logger.log('MessageRenderer.renderInternal updateMessageList with sectionCode ', updateMessageList, sectionCodeToUpdate);

				if (updateMessageList.length === 0)
				{
					return;
				}

				await this.updateMessageList(updateMessageList, sectionCodeToUpdate);

				this.doTick();

				return;
			}

			if (this.messageList.length === 0)
			{
				await this.setMessageList(messageListWithoutDuplicates);

				this.doTick();

				return;
			}

			await this.killDoubleMessage(messageListWithoutDuplicates);
			await this.killUploadingMessages(messageListWithoutDuplicates);

			const newMessageList = [];
			const updateMessageList = [];
			messageListWithoutDuplicates.forEach((message) => {
				const updateRealMessage = this.messageIdCollection.has(message.id);
				const updateTemplateMessage = this.messageIdCollection.has(message.templateId);
				if (updateRealMessage || updateTemplateMessage)
				{
					updateMessageList.push(message);

					return;
				}

				newMessageList.push(message);
			});

			const messageListToAdd = this.#holdMessagesOfRepeatedTurn(newMessageList);
			if (messageListToAdd.length > 0)
			{
				await this.addMessageList(messageListToAdd);
			}

			if (updateMessageList.length > 0)
			{
				await this.updateMessageList(updateMessageList);
			}

			this.doTick();
		}

		isMessageRendered(messageId)
		{
			// a messageId can arrive as a string (e.g. from a native builder tap event),
			// while server message ids are indexed here as numbers — match both, otherwise
			// a transient block update (the form submit lock) is silently dropped
			return this.messageIdCollection.has(messageId)
				|| this.messageIdCollection.has(Number(messageId))
				|| this.messageIdCollection.has(String(messageId));
		}

		/**
		 * @description Redraws the messages already on screen from the current store state, for a
		 * change that belongs to none of them: a setting of the chat the message is drawn by. Only
		 * the messages whose view really changed reach the widget, so the scroll position stays.
		 * @return {Promise}
		 */
		redrawRenderedMessages()
		{
			const operation = this.renderQueuePromise.then(() => this.#redrawRenderedMessages());
			this.renderQueuePromise = operation.catch((error) => {
				logger.error(`${this.constructor.name}.redrawRenderedMessages:`, error);
			});

			return operation;
		}

		async #redrawRenderedMessages()
		{
			const messageList = this.messageList.map(
				(message) => this.prepareStoreMessageForRender(this.getMessageModelByAnyId(message.id) ?? message),
			);

			if (messageList.length === 0)
			{
				return;
			}

			await this.updateMessageList(messageList);
		}

		/**
		 * @description Prepares a raw store model for rendering: the store keeps a reply without the
		 * synthetic quote block, so redrawing straight from the model would drop an already shown quote.
		 * @param {MessagesModelState} message
		 * @return {MessagesModelState}
		 */
		prepareStoreMessageForRender(message)
		{
			// clone before validateQuote: the injected callback is not guaranteed to keep the model intact.
			return this.validateQuote(clone(message));
		}

		/**
		 * @param {Array<MessageId>} messageIdList
		 */
		async delete(messageIdList)
		{
			logger.info('MessageRenderer.delete:', messageIdList);

			for (const id of messageIdList)
			{
				if (this.uploadingMessageCollection.has(id))
				{
					this.uploadingMessageCollection.delete(id);
				}

				if (this.#dropHeldRepeatedTurnMessage(id))
				{
					continue;
				}

				const messageModel = this.getMessageModelByAnyId(id);
				if (!messageModel)
				{
					// neither in the model nor in the rendered list: nothing to remove for this id,
					// while the rest of the list still has to be processed
					continue;
				}

				const wasCopilotProcess = MessageHelper.createByModel(messageModel)?.isCopilotProcess === true;
				const deletingMessages = [id];

				// process delete unread separator
				if (this.idAfterUnreadSeparatorMessage === String(id))
				{
					if (this.getBottomMessage()?.id === String(id))
					{
						delete this.viewMessageCollection[UnreadSeparatorMessage.getDefaultId()];
						this.unreadSeparatorAdded = false;
						this.idAfterUnreadSeparatorMessage = '0';
						this.idBeforeUnreadSeparatorMessage = '0';
						this.afterUnreadSeparatorMessage = null;

						deletingMessages.push(UnreadSeparatorMessage.getDefaultId());
					}
					else
					{
						this.idAfterUnreadSeparatorMessage = this.getRealNextMessage(id)?.id;
						this.afterUnreadSeparatorMessage = clone(this.getMessage(this.idAfterUnreadSeparatorMessage));
					}
				}

				if (this.idBeforeUnreadSeparatorMessage === String(id))
				{
					this.idBeforeUnreadSeparatorMessage = this.getRealPreviousMessage(String(id))?.id ?? '0';
				}

				let previousMessage = this.getPreviousMessage(id);
				let nextMessage = this.getNextMessage(id);

				delete this.viewMessageCollection[id];
				this.messageIdCollection.delete(id);
				this.deleteIdFromStack(messageModel);
				this.messageList = this.messageList.filter((message) => message.id !== id);

				// If the message you want to delete is between two separators, delete the previous separator.
				if (
					previousMessage instanceof DateSeparatorMessage
					&& nextMessage instanceof DateSeparatorMessage
				)
				{
					const previousMessageId = previousMessage.id;
					delete this.viewMessageCollection[previousMessageId];
					this.messageIdCollection.delete(previousMessageId);
					this.deleteIdFromStackById(previousMessageId);
					this.messageList = this.messageList.filter((message) => message.id !== previousMessageId);
					previousMessage = null;

					deletingMessages.push(previousMessageId);
				}

				await this.view.removeMessagesByIds(deletingMessages);

				this.#anchorTurnAfterDeletion(id, wasCopilotProcess);

				const updatedMessages = [];
				if (previousMessage)
				{
					const previousMessageData = this.getMessageModelByAnyId(previousMessage.id);
					if (previousMessageData)
					{
						updatedMessages.push(this.prepareStoreMessageForRender(previousMessageData));
					}
				}

				if (nextMessage)
				{
					const nextMessageData = this.getMessageModelByAnyId(nextMessage.id);
					if (nextMessageData)
					{
						updatedMessages.push(this.prepareStoreMessageForRender(nextMessageData));
					}
				}

				await this.updateMessageList(updatedMessages, null, true);

				if (this.view.isWelcomeScreenShown) // check when delete last message offline
				{
					this.view.hideMessageListLoader();
				}
			}

			const bottomMessage = this.getBottomMessage();

			if (bottomMessage && bottomMessage.type === MessageType.systemText)
			{
				const isSystemDateMessage = bottomMessage.id.includes(MessageIdType.templateSeparatorDate);
				if (isSystemDateMessage)
				{
					delete this.viewMessageCollection[bottomMessage.id];
					this.messageIdCollection.delete(bottomMessage.id);
					this.deleteIdFromStack(bottomMessage);

					await this.view.removeMessagesByIds([bottomMessage.id]);
				}
			}

			await this.#renderHeldRepeatedTurnMessages();
		}

		async clearHistory()
		{
			logger.info('MessageRenderer.clearHistory:');
			this.resetState();

			await this.view.setMessages([]);
		}

		/**
		 * @private
		 */
		async setMessageList(messageList)
		{
			logger.info('MessageRenderer.setMessageList:', clone(messageList));
			this.messageList = [...messageList];
			this.markUploadingMessages(messageList);

			this.updateMessageIndex(this.messageList);

			const viewMessageList = this.dialogLocator.get('message-ui-converter').createMessageList(clone(messageList).reverse());
			let viewMessageListWithTemplate = this.addTemplateMessagesToList(viewMessageList);
			viewMessageListWithTemplate = this.insertMarkedSeparator(messageList, viewMessageListWithTemplate);

			const messageForStack = [...viewMessageListWithTemplate];
			this.putMessageIdToStack(messageForStack.reverse());

			const viewMessageListToSet = this.processNearbyMessagesList(viewMessageListWithTemplate);
			this.view.unreadSeparatorAdded = this.unreadSeparatorAdded;
			this.view.markedSeparatorAdded = this.markedSeparatorAdded;

			if (this.store.getters['messagesModel/isUploadingMessage'](viewMessageListToSet[0]?.id))
			{
				this.view.setMessageIdToScrollAfterSet(viewMessageListToSet[0]?.id);
			}

			await this.view.setMessages(viewMessageListToSet);
			viewMessageListToSet.forEach((message) => {
				this.viewMessageCollection[message.id] = message;
			});

			if (this.isHistoryLimitExceeded())
			{
				logger.log(`${this.constructor.name}.setMessageList.pushPlanLimitMessage`);
				this.sendAnalyticsIsHistoryLimitExceeded(this.dialogId, Analytics.Section.chatStart);

				await this.view.pushMessages([this.getPlanLimitMessage()]);
			}
		}

		/**
		 * @private
		 * @param {Array<MessagesModelState>} messageList
		 */
		async addMessageList(messageList)
		{
			/** @type {Array<MessagesModelState>} */
			const messageListAbove = [];
			/** @type {Array<MessagesModelState>} */
			const messageListBelow = [];
			/** @type {Map<MessageMapBetweenKey, Array<MessagesModelState>>} */
			const messageMapBetween = new Map();
			this.markUploadingMessages(messageList);
			messageList.forEach((message) => {
				if (this.checkIsMessageAbove(message))
				{
					// logger.warn('MessageRenderer insert message above', message);
					messageListAbove.push(message);
				}
				else if (this.checkIsMessageBelow(message))
				{
					// logger.warn('MessageRenderer insert message below', message);
					messageListBelow.push(message);
				}
				else
				{
					const messageId = this.checkIsMessageBetween(message);
					if (!messageId)
					{
						logger.error('MessageRenderer: could not find the position where to place the message', message);

						return;
					}

					if (!messageMapBetween.has(messageId))
					{
						messageMapBetween.set(messageId, []);
					}
					messageMapBetween.get(messageId).push(message);
				}
			});

			if (messageListAbove.length > 0)
			{
				/*
				 This is necessary when inserting unread messages before a push message.
				 The "addMessageListAbove" method cannot move the unread separator.
				 */
				if (this.afterUnreadSeparatorMessage?.push === true)
				{
					const isSomeUnreadMessageAbove = messageListAbove.some((message) => {
						return Boolean(message.unread) === true;
					});

					if (isSomeUnreadMessageAbove)
					{
						await this.deleteUnreadSeparator();
					}
				}

				await this.addMessageListAbove(messageListAbove);
			}

			if (messageListBelow.length > 0)
			{
				await this.addMessageListBelow(messageListBelow);
			}

			if (messageMapBetween.size > 0)
			{
				await this.addMessagesBetween(messageMapBetween);
			}
		}

		/**
		 * @private
		 * @param {MessagesModelState} message
		 * @returns {boolean}
		 */
		checkIsMessageAbove(message)
		{
			const isTemplateMessage = Uuid.isV4(message.id);
			if (isTemplateMessage)
			{
				return false;
			}

			return (
				Type.isNumber(this.messageList[0].id)
				&& Type.isNumber(message.id)
				&& message.id < this.messageList[0].id
			);
		}

		/**
		 * @private
		 * @param {MessagesModelState} message
		 * @returns {boolean}
		 */
		checkIsMessageBelow(message)
		{
			const isTemplateMessage = Uuid.isV4(message.id);
			if (isTemplateMessage)
			{
				return true;
			}

			const size = this.messageList.length - 1;
			const bottomMessage = this.messageList[size];
			if (
				this.uploadingMessageCollection.has(bottomMessage.id)
				&& bottomMessage.previousId < message.id
			)
			{
				return true;
			}

			return (
				Type.isNumber(this.messageList[size].id)
				&& Type.isNumber(message.id)
				&& message.id > this.messageList[size].id
			);
		}

		/**
		 * @private
		 * @param {MessagesModelState} message
		 * @return {number| string | null}
		 */
		checkIsMessageBetween(message)
		{
			for (let i = 0; i < this.messageList.length - 1; i++)
			{
				const previousMessage = this.messageList[i];
				const nextMessage = this.messageList[i + 1];

				if (!Uuid.isV4(previousMessage.id) && !Uuid.isV4(nextMessage.id))
				{
					if (previousMessage.id < message.id && nextMessage.id > message.id)
					{
						return previousMessage.id;
					}
				}
				else if (
					previousMessage.date.getTime() < message.date.getTime()
					&& nextMessage.date.getTime() > message.date.getTime()
				)
				{
					return previousMessage.id;
				}
				else
				{
					logger.warn('MessageRenderer: could not find the position where to place the message', previousMessage, nextMessage, message);

					return previousMessage.id;
				}
			}

			return null;
		}

		/**
		 * @private
		 */
		async addMessageListAbove(messageList)
		{
			logger.info('MessageRenderer.addMessageListAbove:', messageList);
			// eslint-disable-next-line no-param-reassign
			this.messageList = [...messageList, ...this.messageList];
			messageList = messageList.reverse();

			this.updateMessageIndex(messageList);
			const viewMessageList = this.dialogLocator.get('message-ui-converter').createMessageList(clone(messageList));

			const firstStackMessage = this.viewMessageCollection[this.messageIdsStack[0]];
			if (firstStackMessage)
			{
				viewMessageList.unshift(firstStackMessage);
			}

			let viewMessageListWithTemplate = this.addTemplateMessagesToList(viewMessageList);
			viewMessageListWithTemplate = this.insertMarkedSeparator(messageList, viewMessageListWithTemplate);

			const viewMessageListToPush = this.processTopNearbyMessages([...viewMessageListWithTemplate]);

			const updateMessage = firstStackMessage ? viewMessageListToPush.shift() : null;
			this.putMessageIdToStackStart(viewMessageListToPush);
			if (updateMessage)
			{
				await this.updateViewMessages([updateMessage]);
			}

			await this.view.pushMessages(viewMessageListToPush);

			viewMessageListWithTemplate.forEach((message) => {
				this.viewMessageCollection[message.id] = message;
			});

			if (this.isHistoryLimitExceeded())
			{
				await this.pushPlanLimitMessage();
			}
		}

		/**
		 * @private
		 * @desc Add a message to the end of the view message collection
		 * @param {Array<MessagesModelState>} messageList
		 */
		async addMessageListBelow(messageList)
		{
			logger.info('MessageRenderer.addMessageListBelow:', messageList);
			this.updateMessageIndex(messageList);

			const viewMessageList = this.dialogLocator.get('message-ui-converter').createMessageList(clone(messageList));
			const endedMessage = this.getBottomMessage();

			if (endedMessage)
			{
				viewMessageList.unshift(endedMessage);
			}
			let viewMessageListWithTemplate = this.addTemplateMessagesToList(viewMessageList.reverse());
			if (endedMessage)
			{
				viewMessageListWithTemplate = viewMessageListWithTemplate.filter((mes) => mes.id !== endedMessage.id);
			}
			this.putMessageIdToStack([...viewMessageListWithTemplate].reverse());

			viewMessageListWithTemplate.forEach((message) => {
				this.viewMessageCollection[message.id] = message;
			});

			const packAuthorPreviousMessages = this.getPackAuthorPreviousMessages(messageList[0]);
			this.messageList.push(...messageList);

			const packAuthorMessages = [...viewMessageListWithTemplate, ...packAuthorPreviousMessages];
			const viewMessageListToAdd = this.processBottomNearbyMessages(packAuthorMessages);
			if (packAuthorPreviousMessages.length > 0)
			{
				const updateMessageList = viewMessageListToAdd.slice(viewMessageListWithTemplate.length);
				await this.updateViewMessages(updateMessageList);
				const addMessageList = viewMessageListToAdd.slice(0, viewMessageListWithTemplate.length);

				await this.#addNewMessages(addMessageList);
			}
			else
			{
				await this.#addNewMessages(viewMessageListToAdd);
			}

			if (this.#shouldScrollLastMessageToTop(messageList))
			{
				this.view.scrollLastMessageToTop(true);
			}
		}

		/**
		 * @param {Array<Message>} viewMessageList
		 */
		async #addNewMessages(viewMessageList)
		{
			if (!this.#shouldAnimateLastMessage(viewMessageList))
			{
				await this.view.addMessages(viewMessageList);

				return;
			}

			const [lastMessage, ...precedingMessages] = viewMessageList;
			if (precedingMessages.length > 0)
			{
				await this.view.addMessages(precedingMessages);
			}

			await this.view.addAnimateMessageExpand(lastMessage);
		}

		/**
		 * The repeat sends nothing, so the turn gets its anchor here: the deletion of the former
		 * answer is the moment the question becomes the last message again, and only then can the
		 * list pin it to the top the way MessageSender does for a sent question. An earlier scroll
		 * would not survive this deletion - the list is pinned to the bottom, and the freed height
		 * pulls the whole turn down.
		 *
		 * The thinking bubble of the new turn reaches the chat before that deletion, so it is held
		 * back until the anchor is set: drawn in the order it arrives, it would be the last message
		 * at the deletion, and the question would never get the anchor at all.
		 *
		 * @param {MessageId} answerMessageId
		 */
		expectRepeatedAnswerRemoval(answerMessageId)
		{
			this.repeatedAnswerId = String(answerMessageId);

			this.#clearRepeatedTurnHoldTimeout();
			this.#repeatedTurnHoldTimeoutId = setTimeout(
				() => {
					void this.cancelRepeatedAnswerRemoval();
				},
				REPEATED_TURN_HOLD_TIMEOUT,
			);
		}

		/**
		 * Gives up the waiting: an attempt the server refused gets no deletion, and the thinking
		 * bubble of a generation started by somebody else must not wait for one.
		 *
		 * @return {Promise<void>}
		 */
		async cancelRepeatedAnswerRemoval()
		{
			this.repeatedAnswerId = null;
			this.#clearRepeatedTurnHoldTimeout();

			await this.#renderHeldRepeatedTurnMessages();
		}

		/**
		 * A turn of the assistant loses its anchor on two deletions: the former answer a repeat
		 * replaces and the thinking bubble the finished answer arrives instead of. Both free the
		 * height the list is pinned to and pull the whole turn down, so the anchor is set again at
		 * the very moment the question becomes the last message.
		 *
		 * @param {MessageId} deletedMessageId
		 * @param {boolean} wasCopilotProcess
		 */
		#anchorTurnAfterDeletion(deletedMessageId, wasCopilotProcess)
		{
			const isAwaitedAnswer = this.repeatedAnswerId === String(deletedMessageId);
			if (!isAwaitedAnswer && !wasCopilotProcess)
			{
				return;
			}

			if (isAwaitedAnswer)
			{
				this.repeatedAnswerId = null;
				this.#clearRepeatedTurnHoldTimeout();
			}

			if (this.#shouldScrollLastMessageToTop(this.messageList))
			{
				this.view.scrollLastMessageToTop(true);
			}
		}

		/**
		 * @param {Array<MessagesModelState>} messageList
		 * @return {Array<MessagesModelState>} the messages that are drawn right away
		 */
		#holdMessagesOfRepeatedTurn(messageList)
		{
			if (this.repeatedAnswerId === null)
			{
				return messageList;
			}

			return messageList.filter((message) => {
				if (MessageHelper.createByModel(message)?.isCopilotProcess !== true)
				{
					return true;
				}

				// a held bubble keeps arriving with a fresh status line: the last state is the one to draw
				this.heldRepeatedTurnMessages = this.heldRepeatedTurnMessages
					.filter((heldMessage) => String(heldMessage.id) !== String(message.id))
				;
				this.heldRepeatedTurnMessages.push(message);

				return false;
			});
		}

		/**
		 * @return {Promise<void>}
		 */
		async #renderHeldRepeatedTurnMessages()
		{
			if (this.repeatedAnswerId !== null || this.heldRepeatedTurnMessages.length === 0)
			{
				return;
			}

			const messageList = this.heldRepeatedTurnMessages;
			this.heldRepeatedTurnMessages = [];

			await this.render(messageList);
		}

		/**
		 * @param {MessageId} messageId
		 * @return {boolean} whether the deleted message was still being held
		 */
		#dropHeldRepeatedTurnMessage(messageId)
		{
			const heldMessageList = this.heldRepeatedTurnMessages
				.filter((message) => String(message.id) !== String(messageId))
			;
			if (heldMessageList.length === this.heldRepeatedTurnMessages.length)
			{
				return false;
			}

			this.heldRepeatedTurnMessages = heldMessageList;

			return true;
		}

		#clearRepeatedTurnHoldTimeout()
		{
			if (this.#repeatedTurnHoldTimeoutId !== null)
			{
				clearTimeout(this.#repeatedTurnHoldTimeoutId);
				this.#repeatedTurnHoldTimeoutId = null;
			}
		}

		/**
		 * @return {boolean}
		 */
		#isCopilotDirectWithAnimatedScroll()
		{
			if (!Feature.isCopilotAnimatedScrollSupported)
			{
				return false;
			}

			return DialogHelper.createByModel(this.getDialog())?.isCopilotDirect ?? false;
		}

		/**
		 * @param {Array<Message>} viewMessageList
		 * @return {boolean}
		 */
		#shouldAnimateLastMessage(viewMessageList)
		{
			if (viewMessageList.length === 0 || !this.#isCopilotDirectWithAnimatedScroll())
			{
				return false;
			}

			const lastMessage = viewMessageList[0];
			const authorModel = this.store.getters['usersModel/getById'](lastMessage.authorId);

			return authorModel?.botData?.code === BotCode.copilot;
		}

		/**
		 * @param {Array<MessagesModelState>} modelMessageList
		 * @return {boolean}
		 */
		#shouldScrollLastMessageToTop(modelMessageList)
		{
			if (!this.#isCopilotDirectWithAnimatedScroll())
			{
				return false;
			}

			const lastMessage = modelMessageList[modelMessageList.length - 1];

			return lastMessage?.authorId === this.currentUserId;
		}

		/**
		 * @private
		 * @param {Map<number, Array<MessagesModelState>>} messagesMap
		 */
		async addMessagesBetween(messagesMap)
		{
			logger.log(`${this.constructor.name}.addMessagesBetween messagesMap`, messagesMap);
			for (const [pointedMessageId, messageList] of messagesMap.entries())
			{
				logger.info(`${this.constructor.name}.addMessageListBetween:`, pointedMessageId, messageList);

				// section prepare message list
				const viewMessageList = this.dialogLocator.get('message-ui-converter').createMessageList([...messageList]);
				const pointMessage = this.viewMessageCollection[pointedMessageId];
				const nextMessage = this.getRealNextMessage(pointedMessageId);

				viewMessageList.unshift(pointMessage);
				viewMessageList.push(nextMessage);

				let viewMessageListWithTemplate = this.addTemplateMessagesToList([...viewMessageList].reverse());
				logger.log(`${this.constructor.name}.addMessagesBetween viewMessageListWithTemplate`, [...viewMessageListWithTemplate]);

				/*
				 The separator is necessary for the correct formatting of the styles of the latest inserted message.
				 (show avatar and large margin)
				*/
				if (
					pointMessage.id === this.idBeforeUnreadSeparatorMessage
					&& !this.hasUnreadSeparatorIn(viewMessageListWithTemplate)
				)
				{
					logger.log(`${this.constructor.name}.addMessageListBetween: point message is idBeforeUnreadSeparatorMessage. Need inserting unread separator`);
					const messageAfterUnreadSeparator = this.getMessageAfterUnreadSeparator();
					if (
						messageAfterUnreadSeparator instanceof DateSeparatorMessage
						&& viewMessageListWithTemplate.some((message) => message.id === messageAfterUnreadSeparator.id)
					)
					{
						logger.log(`${this.constructor.name}.addMessageListBetween: after unread separator comes date separator, which is present in inserting messages. Need deleting date separator`);

						await this.deleteDateSeparator(messageAfterUnreadSeparator.id);
					}
					viewMessageListWithTemplate = this.insertUnreadSeparator(messageList, [...viewMessageListWithTemplate]);
				}

				viewMessageListWithTemplate = this.insertMarkedSeparator(messageList, viewMessageListWithTemplate);

				const messageListWithStyles = this.processNearbyMessagesList(viewMessageListWithTemplate);
				logger.log(`${this.constructor.name}.addMessageListBetween: messages with styles`, messageListWithStyles);

				/** @type {Map<Message, Array<Message>>} */
				const messageInsertMap = new Map();
				let lastPointMessage = null;
				for (const message of [...messageListWithStyles].reverse()) // reverse for get message list in ascending order
				{
					if (this.viewMessageCollection[message.id])
					{
						messageInsertMap.set(message, []);
						lastPointMessage = message;
						continue;
					}
					messageInsertMap.get(lastPointMessage).push(message);
				}
				logger.log(`${this.constructor.name}.addMessageListBetween: inserting map`, messageInsertMap);
				// end section prepare message list

				// section update local collections
				this.updateMessageIndex(messageList);
				messageListWithStyles.forEach((message) => {
					this.viewMessageCollection[message.id] = message;
				});
				this.putMessagesToMessageListById(pointedMessageId, messageList);
				this.putMessagesCollectionToStack(messageInsertMap);
				// end section local collections

				// section interaction with native
				for (const [localPointMessage, insertedMessageList] of messageInsertMap)
				{
					if (!Type.isArrayFilled(insertedMessageList))
					{
						continue;
					}

					await this.view.insertMessages(localPointMessage.id, [...insertedMessageList].reverse(), 'below');
				}
				const updatedMessageList = [];
				for (const localPointMessage of messageInsertMap.keys())
				{
					const messageModel = this.getMessage(localPointMessage.id);
					if (!messageModel.id)
					{
						continue;
					}

					updatedMessageList.push(messageModel);
				}
				logger.log(`${this.constructor.name}.addMessageListBetween: updating messageList`, updatedMessageList);
				await this.updateMessageList(updatedMessageList, null, true);
				// end section interaction with native
			}
		}

		/**
		 * @private
		 * @desc force update view message by list
		 * @param {Array<Message>} viewMessageList
		 */
		async updateViewMessages(viewMessageList)
		{
			// the display rule of the repeat button is a check of the whole chat: it is built once
			// for the whole list and the panel of every answer only compares identifiers
			const isRegenerateAvailable = CopilotManager.createRegenerateAvailabilityCheck(this.dialogId);

			const updateMessagesObj = {};
			for (const message of viewMessageList)
			{
				const messageObj = this.#updateMessageByType(message, isRegenerateAvailable);
				updateMessagesObj[messageObj.id] = messageObj;
				this.viewMessageCollection[messageObj.id] = messageObj;
				await this.view.updateMessageListById(messageObj.id, messageObj);
			}

			await this.view.updateMessagesByIds(updateMessagesObj);
		}

		/**
		 * @private
		 * @desc update view message by id
		 * @param {number} id
		 * @param {Message} message
		 * @param {string | object | null} updatingBlocks
		 * @return {Promise}
		 */
		async #updateMessageById(id, message, updatingBlocks)
		{
			const messageObj = this.#updateMessageByType(message);

			let updatingBlock = null;
			if (Type.isString(updatingBlocks))
			{
				updatingBlock = updatingBlocks;
			}

			if (Type.isString(updatingBlocks?.[id]))
			{
				updatingBlock = updatingBlocks[id];
			}

			await this.view.updateMessageById(id, messageObj, updatingBlock);
		}

		/**
		 * @param {Message} message
		 * @param {function(number|string): boolean} [isRegenerateAvailable] verdict of the display
		 *   rule of the repeat button, built once for the pass
		 * @return {Message}
		 */
		#updateMessageByType(message, isRegenerateAvailable)
		{
			// a builder message plays its audio from the block, and both audio kinds keep the
			// playback state on the same message model fields
			if (message.type === MessageType.audio || message.type === MessageType.builder)
			{
				return this.updatePlayingTimeByMessage(message);
			}

			if (message.type === MessageType.videoNote)
			{
				return this.updateVideoNoteByMessageId(message);
			}

			if (message.type === MessageType.copilot)
			{
				// a block message of a copilot chat reports the copilot type but still plays block audio
				return this.#updatePlayingTimeIfSupported(
					this.updateCopilotByMessageId(message, isRegenerateAvailable),
				);
			}

			return message;
		}

		/**
		 * @private
		 * @param {Message} message
		 * @return {Message}
		 */
		#updatePlayingTimeIfSupported(message)
		{
			if (!Type.isFunction(message.getIsPlaying))
			{
				return message;
			}

			return this.updatePlayingTimeByMessage(message);
		}

		/**
		 * @private
		 * @param {AudioMessage|BlockMessage} message
		 * @return {AudioMessage|BlockMessage}
		 */
		updatePlayingTimeByMessage(message)
		{
			if (!message.getIsPlaying())
			{
				return message;
			}

			const currentPlayingTime = this.view.getPlayingTime(message.id);
			message.setPlayingTime(currentPlayingTime);

			return message;
		}

		/**
		 * @param {VideoNoteMessage} message
		 * @return {VideoNoteMessage}
		 */
		updateVideoNoteByMessageId(message)
		{
			const { isPlaying, playingTime } = this.store.getters['messagesModel/playbackModel/getPlayback'](this.dialogId, message.id);
			message.setPlayVideoNote(isPlaying, playingTime);

			return message;
		}

		/**
		 * @param {CopilotMessage} message
		 * @param {function(number|string): boolean} [isRegenerateAvailable] verdict of the display
		 *   rule of the repeat button, built once for the pass
		 * @return {CopilotMessage}
		 */
		updateCopilotByMessageId(message, isRegenerateAvailable)
		{
			message.setActions(this.dialogId, message.id, isRegenerateAvailable);

			return message;
		}

		/**
		 * @private
		 * @param {MessagesModelState | null | undefined} modelMessage
		 * @return {Message | null}
		 */
		#getViewMessageByModel(modelMessage)
		{
			if (!modelMessage)
			{
				return null;
			}

			return this.viewMessageCollection[modelMessage.id]
				|| this.viewMessageCollection[modelMessage.templateId]
				|| null;
		}

		/**
		 * @private
		 * @desc Returns previous pack messages ( find by authorId )
		 * @param {MessagesModelState} currentModelMessage
		 * @return {Array<Message>} packMessage
		 */
		getPackAuthorPreviousMessages(currentModelMessage)
		{
			const indexMessage = this.messageIdsStack.findIndex(
				(id) => id === currentModelMessage.id
					|| id === String(currentModelMessage.id) || id === currentModelMessage.templateId,
			);

			if (indexMessage === -1)
			{
				return [];
			}
			const packPreviousMessage = [];
			for (let i = indexMessage - 1; i >= 0; i--)
			{
				const messageId = this.messageIdsStack[i];
				const modelMessage = this.getMessageModelByAnyId(messageId);
				if (modelMessage === null)
				{
					break;
				}

				if (modelMessage.authorId !== currentModelMessage.authorId)
				{
					break;
				}

				const viewMessage = this.#getViewMessageByModel(modelMessage);
				if (!viewMessage)
				{
					break;
				}
				if (String(this.messageIdsStack[i]) === this.idAfterUnreadSeparatorMessage)
				{
					packPreviousMessage.push(viewMessage);
					break;
				}
				packPreviousMessage.push(viewMessage);
			}

			return packPreviousMessage;
		}

		/**
		 * @desc Returns neighboring pack messages ( find by authorId )
		 * @param {MessagesModelState} currentModelMessage
		 * @return {Array<Message>} packMessages
		 * @private
		 */
		getPackAuthorNeighborMessages(currentModelMessage)
		{
			const { id: modelMessageId, templateId: modelMessageTemplateId, authorId } = currentModelMessage;
			const modelMessageIdStr = String(modelMessageId);
			const indexMessage = this.messageIdsStack.findIndex(
				(id) => id === modelMessageId || id === modelMessageIdStr || id === modelMessageTemplateId,
			);

			if (indexMessage === -1)
			{
				return [];
			}

			const centerMessage = this.#getViewMessageByModel(currentModelMessage);
			if (!centerMessage)
			{
				return [];
			}

			const packMessage = [centerMessage]; // push center message on start iterable
			for (let i = indexMessage + 1; i < this.messageIdsStack.length; i++) // get newest messages
			{
				const modelMessage = this.getMessageModelByAnyId(this.messageIdsStack[i]);
				if (modelMessage === null)
				{
					break;
				}

				if (modelMessage.authorId !== authorId
					|| String(this.messageIdsStack[i]) === this.idAfterUnreadSeparatorMessage)
				{
					break;
				}

				const viewMessage = this.#getViewMessageByModel(modelMessage);
				if (!viewMessage)
				{
					break;
				}
				packMessage.push(viewMessage);
			}

			// if current message id === idAfterUnreadSeparatorMessage, then don`t find the oldest message
			if (String(modelMessageId) === this.idAfterUnreadSeparatorMessage
				|| modelMessageTemplateId === this.idAfterUnreadSeparatorMessage)
			{
				return packMessage;
			}

			for (let i = indexMessage - 1; i >= 0; i--) // get oldest messages
			{
				if (modelMessageId === this.messageIdsStack[i] || modelMessageIdStr === this.messageIdsStack[i])
				{
					continue;
				}

				const modelMessage = this.getMessageModelByAnyId(this.messageIdsStack[i]);
				if (modelMessage === null)
				{
					break;
				}

				if (modelMessage.authorId !== authorId)
				{
					break;
				}

				const viewMessage = this.#getViewMessageByModel(modelMessage);
				if (!viewMessage)
				{
					break;
				}
				if (String(this.messageIdsStack[i]) === this.idAfterUnreadSeparatorMessage)
				{
					packMessage.unshift(viewMessage);
					break;
				}
				packMessage.unshift(viewMessage);
			}

			return packMessage;
		}

		/**
		 * @desc Returns previous message by id (if current message is after unread return null )
		 * @param {number} currentMessageId
		 * @return {null|Message}
		 * @private
		 */
		getPreviousMessage(currentMessageId)
		{
			if (String(currentMessageId) === this.idAfterUnreadSeparatorMessage)
			{
				return this.viewMessageCollection[MessageIdType.templateSeparatorUnread];
			}

			const messageModel = this.getMessageModelByAnyId(currentMessageId);
			if (!messageModel)
			{
				return null;
			}

			const indexId = this.messageIdsStack.findIndex(
				(id) => id === currentMessageId
					|| id === String(currentMessageId)
					|| id === messageModel.id
					|| id === messageModel.templateId,
			);

			return indexId === -1 ? null : this.viewMessageCollection[this.messageIdsStack[indexId - 1]];
		}

		/**
		 * @private
		 * @param currentMessageId
		 * @return {Message|null}
		 */
		getRealPreviousMessage(currentMessageId)
		{
			const currentMessageIndex = this.messageIdsStack.indexOf(String(currentMessageId));

			if (currentMessageIndex === -1)
			{
				return null;
			}

			/** @type{Message || null} */
			let result = null;

			for (const messageId of this.messageIdsStack.slice(0, currentMessageIndex).reverse())
			{
				const message = this.viewMessageCollection[messageId];
				if (
					!message
					|| message instanceof DateSeparatorMessage
					|| message instanceof UnreadSeparatorMessage
				)
				{
					continue;
				}

				result = message;
				break;
			}

			return result;
		}

		/**
		 * @private
		 * @desc Returns next message by id
		 * @param {number} currentMessageId
		 * @return {Message|null|undefined}
		 */
		getNextMessage(currentMessageId)
		{
			const messageModel = this.getMessageModelByAnyId(currentMessageId);
			if (!messageModel)
			{
				return null;
			}

			const indexMessage = this.messageIdsStack.findIndex(
				(id) => id === currentMessageId
					|| id === String(currentMessageId)
					|| id === messageModel.id
					|| id === messageModel.templateId,
			);

			if (indexMessage === -1)
			{
				return null;
			}

			const nextMessage = this.viewMessageCollection[this.messageIdsStack[indexMessage + 1]];
			if (nextMessage && String(nextMessage.id) === this.idAfterUnreadSeparatorMessage)
			{
				return this.viewMessageCollection[MessageIdType.templateSeparatorUnread];
			}

			return nextMessage;
		}

		/**
		 * @private
		 * @param currentMessageId
		 * @return {Message|null}
		 */
		getRealNextMessage(currentMessageId)
		{
			const currentMessageIndex = this.messageIdsStack.indexOf(String(currentMessageId));

			if (currentMessageIndex === -1)
			{
				return null;
			}

			/** @type{Message || null} */
			let result = null;

			for (const messageId of this.messageIdsStack.slice(currentMessageIndex + 1))
			{
				const message = this.viewMessageCollection[messageId];
				if (
					!message
					|| message instanceof DateSeparatorMessage
					|| message instanceof UnreadSeparatorMessage
				)
				{
					continue;
				}

				result = message;
				break;
			}

			return result;
		}

		/**
		 * @private
		 * @desc Return bottom (last) message from messageIdCollection
		 * @return {Message}
		 */
		getBottomMessage()
		{
			return this.viewMessageCollection[this.messageIdsStack[this.messageIdsStack.length - 1]];
		}

		/**
		 * @param {Array<MessagesModelState>} messageList
		 * @param {string | object | null} updatingBlocks
		 * @param {boolean} skipCheckEquality
		 */
		async updateMessageList(messageList, updatingBlocks = null, skipCheckEquality = false)
		{
			logger.info(`${this.constructor.name}.updateMessageList:`, messageList, updatingBlocks, skipCheckEquality);

			messageList.forEach((message) => {
				if (this.messageIdCollection.has(message.templateId))
				{
					this.messageIdCollection.delete(message.templateId);
					this.messageIdCollection.add(message.id);
					this.messageList = this.messageList.map((listMessage) => {
						if (listMessage.id === message.templateId)
						{
							return message;
						}

						return listMessage;
					});
					const messageIdsStackIndex = this.messageIdsStack.indexOf(message.templateId);
					if (messageIdsStackIndex !== -1)
					{
						this.messageIdsStack.splice(messageIdsStackIndex, 1, String(message.id));
					}
				}
			});

			const dialog = this.getDialog();
			const options = this.dialogLocator.get('message-ui-converter').prepareSharedOptionsForMessages(dialog);

			for (const messageListItem of messageList)
			{
				const viewMessageItem = this.dialogLocator.get('message-ui-converter').createMessage(messageListItem, options);
				const packAuthorMessages = this.getPackAuthorNeighborMessages(messageListItem);
				const indexPackMessage = packAuthorMessages.findIndex(
					(message) => message.id === viewMessageItem.id || message.id === messageListItem.templateId,
				);

				const formattedMessage = this.processNearbyMessages(
					packAuthorMessages[indexPackMessage - 1] || this.getPreviousMessage(messageListItem.id),
					viewMessageItem,
					packAuthorMessages[indexPackMessage + 1] || this.getNextMessage(messageListItem.id),
				);

				if (
					this.viewMessageCollection[formattedMessage.id] instanceof Message
					&& (skipCheckEquality || !isEqual(formattedMessage, this.viewMessageCollection[formattedMessage.id]))
				)
				{
					logger.log(`${this.constructor.name}.updateMessageList update message by id`, formattedMessage.id);

					await this.#updateMessageById(formattedMessage.id, formattedMessage, updatingBlocks);
					this.viewMessageCollection[formattedMessage.id] = formattedMessage;
				}

				if (
					messageListItem.templateId.length > 0
					&& this.viewMessageCollection[messageListItem.templateId] instanceof Message
					&& !isEqual(formattedMessage, this.viewMessageCollection[messageListItem.templateId])
				)
				{
					logger.log(`${this.constructor.name}.updateMessageList update message by template id`, messageListItem.templateId);

					await this.#updateMessageById(messageListItem.templateId, formattedMessage, updatingBlocks);

					if (Type.isNumber(messageListItem.id))
					{
						logger.log(
							`${this.constructor.name}.updateMessageList replace templateId with id in viewMessageCollection`,
							messageListItem.templateId,
							messageListItem.id,
						);

						this.viewMessageCollection[messageListItem.id] = formattedMessage;

						delete this.viewMessageCollection[messageListItem.templateId];
					}
					else
					{
						this.viewMessageCollection[messageListItem.templateId] = formattedMessage;
					}
				}

				if (this.isHistoryLimitExceeded() && !this.isHasPrevMorePage())
				{
					await this.pushPlanLimitMessage();
				}
			}
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {string} blockId
		 * @param {object} options - { animated }
		 * @return {Promise}
		 */
		async renderMessageBlock(modelMessage, blockId, options)
		{
			logger.log('MessageRenderer.renderMessageBlock:', modelMessage.id, options);

			// the point covers the wait in the render queue, the model-to-view
			// conversion and the native block update
			const point = new PerfPoint('IM Block Render Message Block', `message ${modelMessage.id}`).start();

			this.renderQueuePromise = this.renderQueuePromise
				.then(async () => {
					const dialog = this.getDialog();
					const converter = this.dialogLocator.get('message-ui-converter');
					const sharedOptions = converter.prepareSharedOptionsForMessages(dialog);
					const viewMessage = converter.createMessage(modelMessage, sharedOptions);

					const currentViewMessage = this.viewMessageCollection[viewMessage.id];
					if (currentViewMessage instanceof Message)
					{
						viewMessage.setAuthorTopMessage(currentViewMessage.isAuthorTopMessage);
						viewMessage.setAuthorBottomMessage(currentViewMessage.isAuthorBottomMessage);
						viewMessage.setShowAvatar(modelMessage, currentViewMessage.showAvatar);
						viewMessage.setShowUsername(modelMessage, currentViewMessage.showUsername);
					}

					// the update path recreates the view message, so re-hide the avatar in private dialogs
					const dialogType = dialog?.type;
					if (dialogType === DialogType.user || dialogType === DialogType.private)
					{
						this.preparePrivateMessage(viewMessage, modelMessage);
					}

					this.viewMessageCollection[viewMessage.id] = viewMessage;

					await this.view.updateMessageBlock(viewMessage, blockId, options);
					point.end();

					this.doTick();
				})
				.catch((error) => {
					point.end();
					logger.error('MessageRenderer.renderMessageBlock error:', error);
				})
			;

			await this.renderQueuePromise;
		}

		/**
		 * @private
		 * @description Filters duplicate messages in the list, leaving the last of the duplicates.
		 * This is necessary to avoid displaying the same message multiple times.
		 * @param {Array<MessagesModelState>} messageList
		 * @return {Array<MessagesModelState>}
		 */
		filterDuplicateMessages(messageList)
		{
			const filteredInfo = {
				wasFiltered: false,
				duplicateIds: new Set(),
			};

			const messageListWithoutDuplicates = [];
			/**
			 * @type {Map<string|number, {index: number}>}
			 */
			const existingMessageCollection = new Map();
			messageList.forEach((message, index) => {
				const existingMessage = existingMessageCollection.get(message.id);
				if (Type.isUndefined(existingMessage))
				{
					existingMessageCollection.set(message.id, {
						index,
					});
					messageListWithoutDuplicates.push(message);

					return;
				}

				const messageIndex = existingMessage.index;
				messageListWithoutDuplicates[messageIndex] = message;
				filteredInfo.wasFiltered = true;
				filteredInfo.duplicateIds.add(message.id);
			});

			if (filteredInfo.wasFiltered)
			{
				logger.warn('MessageRenderer.filterDuplicateMessages:', filteredInfo, messageList, messageListWithoutDuplicates);
			}

			return messageListWithoutDuplicates;
		}

		/**
		 * @private
		 * @desc Start check for double message with templateId and delete it
		 * @param {Array} messageList
		 */
		async killDoubleMessage(messageList)
		{
			for (const message of messageList)
			{
				if (message.templateId && message.id)
				{
					const doubleInMessageIdsStack = this.messageIdsStack.filter(
						(messId) => messId === message.templateId || messId === message.id || messId === String(message.id),
					);

					if (doubleInMessageIdsStack.length > 1 && this.viewMessageCollection[message.templateId])
					{
						await this.view.removeMessagesByIds([message.templateId]);
						logger.warn('MessageRenderer.killDoubleMessage: founded', doubleInMessageIdsStack);
						await this.delete([message.templateId]);
					}
				}
			}
		}

		/**
		 * @private
		 * @param {Array<MessagesModelState>} messageList
		 * @returns {Promise<void>}
		 */
		async killUploadingMessages(messageList)
		{
			const messageListToDelete = [];
			for (const message of messageList)
			{
				if (!Type.isNumber(message.id))
				{
					continue;
				}

				if (!this.uploadingMessageCollection.has(message.templateId))
				{
					continue;
				}

				const messageIndex = this.messageIdsStack.indexOf(message.templateId);
				if (messageIndex === -1)
				{
					continue;
				}

				const messageListFromCurrentToBottom = this.messageIdsStack.slice(messageIndex, this.messageIdsStack.length);
				if (
					Type.isArrayFilled(messageListFromCurrentToBottom)
					&& !messageListFromCurrentToBottom.every((messageId) => this.uploadingMessageCollection.has(messageId))
				)
				{
					messageListToDelete.push(message.templateId);
				}

				this.uploadingMessageCollection.delete(message.templateId);
			}

			if (Type.isArrayFilled(messageListToDelete))
			{
				await this.delete(messageListToDelete);
			}
		}

		/**
		 * @private
		 * @param {Array<MessagesModelState>} messageList
		 */
		markUploadingMessages(messageList)
		{
			for (const message of messageList)
			{
				if (!Uuid.isV4(message.id))
				{
					continue;
				}

				if (this.store.getters['messagesModel/isUploadingMessage'](message.id))
				{
					this.uploadingMessageCollection.add(message.id);
				}
			}
		}

		/**
		 * @private
		 */
		updateMessageIndex(messageList)
		{
			messageList.forEach((message) => {
				this.messageIdCollection.add(message.id);
			});
		}

		/**
		 * @private
		 * @desc Method push id to the end ( upper ) stack
		 * @param {Array<Message>} messageList
		 */
		putMessageIdToStack(messageList)
		{
			messageList.forEach((message) => {
				if (!message.id.includes(MessageIdType.templateSeparatorUnread))
				{
					this.messageIdsStack.push(message.id);
				}
			});
		}

		/**
		 * @private
		 * @desc Method unshift id to the start ( down ) stack
		 * @param {Array<MessagesModelState>} messageList
		 */
		putMessageIdToStackStart(messageList)
		{
			messageList.forEach((message) => {
				if (!message.id.includes(MessageIdType.templateSeparatorUnread))
				{
					this.messageIdsStack.unshift(message.id);
				}
			});
		}

		/**
		 * @private
		 * @desc messageIdsStack stores all message IDs except for the unread separator message, so two cases need to be handled
		 * 1) messageCollection stores [ pointMessage1 => [], UnreadSeparator => [message1, message2]]
		 * 2) messageCollection stores [ pointMessage1 => [message1, ...], UnreadSeparator => [message2, message3,...]]
		 * @param {Map<Message | UnreadSeparatorMessage, Array<Message>>} messageCollection
		 */
		putMessagesCollectionToStack(messageCollection)
		{
			logger.log(`${this.constructor.name}.putMessagesCollectionToStack`, messageCollection);

			let lastPointMessage = null;
			let useLastPointMessage = false;
			for (const [localPointMessage, messageList] of messageCollection)
			{
				useLastPointMessage = false;
				if (Type.isNull(lastPointMessage))
				{
					lastPointMessage = localPointMessage;
				}

				if (!Type.isArrayFilled(messageList))
				{
					continue;
				}

				if (localPointMessage instanceof UnreadSeparatorMessage)
				{
					useLastPointMessage = true;
				}

				const pointMessageId = useLastPointMessage
					? lastPointMessage.id
					: localPointMessage.id
				;

				const index = this.messageIdsStack.indexOf(pointMessageId);
				if (index === -1)
				{
					logger.error(`${this.constructor.name}.putMessagesCollectionToStack error: messageId not fount in stack`, pointMessageId);
					continue;
				}

				const messageIdList = messageList.map((message) => message.id);
				this.messageIdsStack.splice(index + 1, 0, ...messageIdList);
				lastPointMessage = messageList[messageList.length - 1];
			}
		}

		/**
		 * @private
		 * @param {string || number} pointedId
		 * @param {Array<MessagesModelState>} messageList
		 * @return {boolean}
		 */
		putMessagesToMessageListById(pointedId, messageList)
		{
			let indexId = this.messageList.findIndex((message) => message.id === pointedId || Number(message.id) === pointedId);
			if (indexId === -1)
			{
				const stackMessageIndex = this.messageIdsStack.indexOf(pointedId); // if id is separator
				if (stackMessageIndex === -1)
				{
					return false;
				}

				pointedId = Number(this.messageIdsStack[stackMessageIndex - 1]);

				indexId = this.messageList.findIndex((message) => message.id === pointedId || Number(message.id) === pointedId);
			}

			this.messageList.splice(indexId + 1, 0, ...messageList);

			return true;
		}

		/**
		 * @private
		 * @return {Array<Message>}
		 */
		addTemplateMessagesToList(messageList)
		{
			const messageListWithTemplate = [];
			const dialogModelState = this.getDialog();
			// a zero boundary draws no plate of new messages: a local mark already draws the only plate
			// of the feed, and the gesture that set it rolled this very boundary back
			const lastReadId = this.hasLocalMark() ? 0 : dialogModelState.lastReadId;

			messageList.reverse().forEach((message, index, messageList) => {
				if (Type.isNil(message))
				{
					return;
				}
				const isOldestMessage = index === 0;
				if (isOldestMessage)
				{
					const oldestMessage = this.getMessage(message.id);
					if (!oldestMessage)
					{
						messageListWithTemplate.push(message);

						return;
					}

					const isUnread = !Uuid.isV4(message.id)
						&& lastReadId < oldestMessage.id
						&& oldestMessage.authorId !== this.currentUserId;
					if (
						isUnread
						&& lastReadId !== 0
						&& this.unreadSeparatorAdded === false
					)
					{
						logger.warn(`${this.constructor.name}: Unread separator displayed by isOldestMessage branch`);
						messageListWithTemplate.push(new UnreadSeparatorMessage());
						this.unreadSeparatorAdded = true;
						this.idAfterUnreadSeparatorMessage = String(message.id);
						this.afterUnreadSeparatorMessage = clone(this.getMessage(message.id));
					}

					messageListWithTemplate.push(message);

					return;
				}

				const isNewestMessage = index === messageList.length - 1;
				if (isNewestMessage)
				{
					const previousNeighbor = messageList[index - 1];
					if (Type.isNil(previousNeighbor))
					{
						messageListWithTemplate.push(message);

						return;
					}
					const previousMessage = this.getMessage(previousNeighbor.id);
					const newestMessage = this.getMessage(messageList[index].id);
					if (!previousMessage?.date || !newestMessage?.date)
					{
						messageListWithTemplate.push(message);

						return;
					}
					const previousMessageDate = this.toDateCode(previousMessage.date);
					const newestMessageDate = this.toDateCode(newestMessage.date);

					const isUnread = !Uuid.isV4(newestMessage.id)
						&& lastReadId < newestMessage.id
						&& newestMessage.authorId !== this.currentUserId;
					if (
						isUnread
						&& lastReadId !== 0
						&& this.unreadSeparatorAdded === false
					)
					{
						logger.warn(`${this.constructor.name}: Unread separator displayed by isNewestMessage branch`);
						messageListWithTemplate.push(new UnreadSeparatorMessage());
						this.unreadSeparatorAdded = true;
						this.idAfterUnreadSeparatorMessage = String(newestMessage.id);
						this.idBeforeUnreadSeparatorMessage = String(previousMessage.id);
						this.afterUnreadSeparatorMessage = clone(this.getMessage(messageList[index].id));
					}

					if (previousMessageDate !== newestMessageDate)
					{
						const dateSeparatorSystemMessage = this.getSeparator(newestMessage.date);
						messageListWithTemplate.push(dateSeparatorSystemMessage);
					}

					messageListWithTemplate.push(message);

					return;
				}

				const previousNeighbor = messageList[index - 1];
				const currentNeighbor = messageList[index];
				if (Type.isNil(previousNeighbor) || Type.isNil(currentNeighbor))
				{
					messageListWithTemplate.push(message);

					return;
				}
				const previousMessage = this.getMessage(previousNeighbor.id);
				const currentMessage = this.getMessage(currentNeighbor.id);
				if (!previousMessage?.date || !currentMessage?.date)
				{
					messageListWithTemplate.push(message);

					return;
				}

				const isReadPrevious = (!Uuid.isV4(previousMessage.id)
					&& lastReadId >= previousMessage.id)
					|| this.uploadingMessageCollection.has(previousMessage.id)
				;
				const isUnreadCurrent = !Uuid.isV4(currentMessage.id)
					&& lastReadId < currentMessage.id
					&& currentMessage.authorId !== serviceLocator.get('core').getUserId()
				;

				if (
					isReadPrevious
					&& isUnreadCurrent
					&& lastReadId !== 0
					&& this.unreadSeparatorAdded === false
				)
				{
					logger.warn(`${this.constructor.name}: Unread separator displayed by isReadPrevious and isUnreadCurrent branch`);
					messageListWithTemplate.push(new UnreadSeparatorMessage());
					this.unreadSeparatorAdded = true;
					this.idAfterUnreadSeparatorMessage = String(messageList[index].id);
					this.idBeforeUnreadSeparatorMessage = String(previousMessage.id);
					this.afterUnreadSeparatorMessage = clone(this.getMessage(messageList[index].id));
				}

				const previousMessageDate = this.toDateCode(previousMessage.date);
				const currentMessageDate = this.toDateCode(currentMessage.date);
				if (previousMessageDate !== currentMessageDate)
				{
					const dateSeparatorSystemMessage = this.getSeparator(currentMessage.date);
					messageListWithTemplate.push(dateSeparatorSystemMessage);
				}

				messageListWithTemplate.push(message);
			});

			messageListWithTemplate.forEach((messageTemplate) => {
				if (messageTemplate.type === MessageType.systemText)
				{
					this.prepareSystemMessage(messageTemplate);
				}

				if (messageTemplate.type === MessageType.unsupported)
				{
					this.prepareUnsupportedMessage(messageTemplate);
				}
			});

			return messageListWithTemplate.reverse();
		}

		/**
		 * @private
		 */
		processNearbyMessagesList(messageList)
		{
			return messageList
				.filter((message) => !Type.isNil(message))
				.reverse()
				.map((message, index, list) => {
					const previousMessage = list[index - 1];
					const nextMessage = list[index + 1];

					return this.processNearbyMessages(previousMessage, message, nextMessage);
				})
				.reverse()
			;
		}

		/**
		 * @private
		 */
		processTopNearbyMessages(messageList)
		{
			return messageList
				.filter((message) => !Type.isNil(message))
				.reverse()
				.map((message, index, list) => {
					const previousMessage = list[index - 1];
					const nextMessage = list[index + 1] || this.getNextMessage(message?.id);

					return this.processNearbyMessages(previousMessage, message, nextMessage);
				})
				.reverse()
			;
		}

		/**
		 * @private
		 * @return {Array<Message>}
		 */
		processBottomNearbyMessages(messageList)
		{
			return messageList
				.filter((message) => !Type.isNil(message))
				.reverse()
				.map((message, index, list) => {
					const previousMessage = index === 0 ? this.getPreviousMessage(message.id) : list[index - 1];
					const nextMessage = list[index + 1];

					return this.processNearbyMessages(previousMessage, message, nextMessage);
				})
				.reverse()
			;
		}

		/**
		 * @private
		 */
		processNearbyMessages(previousMessage, message, nextMessage)
		{
			if (
				!(message instanceof Message)
				|| message instanceof UnreadSeparatorMessage
				|| message instanceof DateSeparatorMessage
			)
			{
				return message;
			}
			const dialogModelState = this.getDialog();
			const dialogType = dialogModelState?.type;
			const isPrivateDialog = dialogType === DialogType.user || dialogType === DialogType.private;
			if (!previousMessage)
			{
				const modelMessage = this.getMessage(message?.id);
				const nextModelMessage = this.getMessage(nextMessage?.id);

				// Current is the top of chat -> top of author group by definition.
				message.setAuthorTopMessage(true);
				message.setAuthorBottomMessage(false);

				/** margins block */
				this.setMargins(null, modelMessage, nextModelMessage, message);

				const sameAuthorBelow = !Type.isNil(nextModelMessage?.authorId)
					&& nextModelMessage.authorId === modelMessage?.authorId;

				/** avatar block */
				if (sameAuthorBelow)
				{
					// Top of multi-message group: avatar lives on the bottom message.
					message.setShowAvatar(modelMessage, false);
				}
				else
				{
					// Solo group: different author below or no next message at all.
					message.setAuthorBottomMessage(true);
					message.setShowAvatar(modelMessage, true);
				}

				const isYourMessage = modelMessage?.authorId === this.currentUserId;
				if (isYourMessage)
				{
					message.setShowAvatar(modelMessage, false);
				}

				if (message.type === MessageType.systemText)
				{
					this.prepareSystemMessage(message);
				}

				if (isPrivateDialog)
				{
					this.preparePrivateMessage(message, modelMessage);
				}

				if (message.type === MessageType.unsupported)
				{
					this.prepareUnsupportedMessage(message);
				}

				return message;
			}

			const previousModelMessage = this.getMessage(previousMessage.id);
			const modelMessage = this.getMessage(message.id);
			if (!nextMessage)
			{
				message.setAuthorTopMessage(true);
				message.setAuthorBottomMessage(true);

				if (previousModelMessage?.authorId
					&& previousModelMessage.authorId === modelMessage?.authorId
					&& previousModelMessage.id !== modelMessage.id)
				{
					message.setAuthorTopMessage(false);
					message.setShowUsername(modelMessage, false);
				}

				if (isPrivateDialog)
				{
					this.preparePrivateMessage(message, modelMessage);
				}
				else if (modelMessage?.authorId)
				{
					message.setShowAvatar(modelMessage, true);
				}

				if (message.type === MessageType.systemText)
				{
					this.prepareSystemMessage(message);
				}

				if (message.type === MessageType.unsupported)
				{
					this.prepareUnsupportedMessage(message);
				}

				return message;
			}

			const nextModelMessage = this.getMessage(nextMessage.id);

			/** username block */
			if (previousModelMessage.authorId === modelMessage.authorId
				&& previousModelMessage.id !== modelMessage.id
				&& previousModelMessage.id !== nextModelMessage.id)
			{
				message.setShowUsername(modelMessage, false);
			}

			/** margins block */
			this.setMargins(previousModelMessage, modelMessage, nextModelMessage, message);

			/** avatar block */
			if (nextModelMessage.authorId === modelMessage.authorId)
			{
				message.setShowAvatar(modelMessage, false);
				message.setAuthorBottomMessage(false);
				message.setAuthorTopMessage(false);
			}

			if (nextModelMessage.authorId !== modelMessage.authorId)
			{
				message.setShowAvatar(modelMessage, true);
			}

			/** tail block */
			if (previousModelMessage.authorId !== modelMessage.authorId)
			{
				message.setAuthorTopMessage(true);
				message.setAuthorBottomMessage(false);
			}

			if (nextModelMessage.authorId === modelMessage.authorId
				&& previousModelMessage.authorId === modelMessage.authorId)
			{
				message.setAuthorTopMessage(false);
				message.setAuthorBottomMessage(false);
			}

			if (nextModelMessage.authorId !== modelMessage.authorId)
			{
				message.setAuthorBottomMessage(true);
			}

			const isYourMessage = modelMessage.authorId === this.currentUserId;
			if (isYourMessage)
			{
				message.setShowAvatar(modelMessage, false);
			}

			if (isPrivateDialog)
			{
				this.preparePrivateMessage(message, modelMessage);
			}

			if (message.type === MessageType.systemText)
			{
				this.prepareSystemMessage(message);
			}

			if (message.type === MessageType.unsupported)
			{
				this.prepareUnsupportedMessage(message);
			}

			return message;
		}

		/**
		 * @private
		 * @desc Set property for message in private chat
		 * @param {Message} message
		 * @param {MessagesModelState} modelMessage
		 */
		preparePrivateMessage(message, modelMessage)
		{
			message.setShowAvatar(modelMessage, false);
			message.setAvatarUri(null);
			message.setShowUsername(modelMessage, false);
		}

		/**
		 * @private
		 * @desc Set property for system message with type 'system-text' (manage participant, change title and other)
		 * @param {Message} message
		 */
		prepareSystemMessage(message)
		{
			message.setShowAvatarForce(false);
			message.setAvatarUri(null);
		}

		/**
		 * @private
		 * @desc Set property for unsupported message with type 'unsupported'
		 * @param {UnsupportedMessage} message
		 */
		prepareUnsupportedMessage(message)
		{
			message.setAvatarUnsupportedMessage();
		}

		/**
		 * @private
		 * @desc Set margins to message by his position
		 * @param {MessagesModelState} previousModelMessage
		 * @param {MessagesModelState} modelMessage
		 * @param {MessagesModelState} nextModelMessage
		 * @param {Message} message
		 */
		setMargins(previousModelMessage, modelMessage, nextModelMessage, message)
		{
			if (
				previousModelMessage?.authorId !== modelMessage?.authorId
				&& nextModelMessage?.authorId !== modelMessage?.authorId
			) // for alone message
			{
				message.setMarginTop(4);
				message.setMarginBottom(4);
			}

			if (
				previousModelMessage?.authorId !== modelMessage?.authorId
				&& nextModelMessage?.authorId === modelMessage?.authorId
			) // for first message in group
			{
				message.setMarginTop(4);
				message.setMarginBottom(0);
			}

			if (
				previousModelMessage?.authorId === modelMessage?.authorId
				&& nextModelMessage?.authorId === modelMessage?.authorId
			) // for message of the middle
			{
				message.setMarginTop(4);
				message.setMarginBottom(0);
			}

			if (
				previousModelMessage?.authorId === modelMessage?.authorId
				&& nextModelMessage?.authorId !== modelMessage?.authorId
			) // for ended message in group
			{
				message.setMarginTop(4);
				message.setMarginBottom(4);
			}
		}

		/**
		 * @private
		 * @return {MessagesModelState | {}}
		 */
		getMessage(messageId)
		{
			if (Uuid.isV4(messageId))
			{
				return this.store.getters['messagesModel/getByTemplateId'](messageId) ?? {};
			}

			return this.store.getters['messagesModel/getById'](messageId);
		}

		/**
		 * @private
		 * @desc Find model by id or templateId from store or current context
		 * @param {String|Number} messageId
		 * @return {MessagesModelState|null}
		 */
		getMessageModelByAnyId(messageId)
		{
			let modelMessage = this.store.getters['messagesModel/getById'](messageId);
			if (Type.isUndefined(modelMessage) || !('id' in modelMessage)) // getMessageById may returns {}
			{
				modelMessage = this.store.getters['messagesModel/getByTemplateId'](messageId);
				if (!modelMessage)
				{
					modelMessage = this.messageList.find(
						(message) => message.id === messageId || message.templateId === messageId,
					);

					if (!modelMessage)
					{
						return null;
					}
				}
			}

			return modelMessage;
		}

		/**
		 * @private
		 * @desc Remove id from this.messageIdsStack with filter and mutation current data
		 * @param {MessagesModelState} messageModel
		 */
		deleteIdFromStack(messageModel)
		{
			const indexDeletedMessage = this.messageIdsStack.findIndex(
				(idFromStack) => idFromStack === messageModel.id
					|| idFromStack === String(messageModel.id)
					|| idFromStack === messageModel.templateId,
			);
			this.messageIdsStack = this.messageIdsStack.filter((el, index) => index !== indexDeletedMessage);
		}

		/**
		 * @private
		 */
		deleteIdFromStackById(messageId)
		{
			this.messageIdsStack = this.messageIdsStack.filter((id) => id !== messageId);
		}

		/**
		 * @private
		 */
		async deleteDateSeparator(id)
		{
			delete this.viewMessageCollection[id];
			this.messageIdCollection.delete(id);
			this.deleteIdFromStackById(id);
			this.messageList = this.messageList.filter((message) => message.id !== id);

			await this.view.removeMessagesByIds([id]);
		}

		/**
		 * @private
		 */
		async deleteUnreadSeparator()
		{
			await this.view.removeMessagesByIds([MessageIdType.templateSeparatorUnread]);

			delete this.viewMessageCollection[MessageIdType.templateSeparatorUnread];
			this.idAfterUnreadSeparatorMessage = '0';
			this.idBeforeUnreadSeparatorMessage = '0';
			this.afterUnreadSeparatorMessage = null;
			this.unreadSeparatorAdded = false;
			this.view.unreadSeparatorAdded = false;
		}

		/**
		 * @param {number} firstUnreadMessageId
		 */
		addUnreadSeparatorDynamic(firstUnreadMessageId)
		{
			const operation = this.renderQueuePromise.then(() => this.#addUnreadSeparatorDynamic(firstUnreadMessageId));
			this.renderQueuePromise = operation.catch((error) => {
				logger.error('MessageRenderer.addUnreadSeparatorDynamic:', error);
			});

			return operation;
		}

		async #addUnreadSeparatorDynamic(firstUnreadMessageId)
		{
			if (this.hasLocalMark())
			{
				return;
			}

			const firstUnreadStringId = String(firstUnreadMessageId);
			const stackIndex = this.messageIdsStack.indexOf(firstUnreadStringId);
			if (stackIndex === -1)
			{
				return;
			}

			if (this.unreadSeparatorAdded && this.idAfterUnreadSeparatorMessage === firstUnreadStringId)
			{
				return;
			}

			if (this.unreadSeparatorAdded)
			{
				const previousBoundary = [this.idBeforeUnreadSeparatorMessage, this.idAfterUnreadSeparatorMessage];
				await this.deleteUnreadSeparator();
				await this.#updateUnreadSeparatorNeighbors(previousBoundary);
			}

			const previousMessageId = this.getRealPreviousMessage(firstUnreadStringId)?.id ?? '0';
			const previousItem = this.viewMessageCollection[this.messageIdsStack[stackIndex - 1]];
			const insertionIndex = previousItem instanceof DateSeparatorMessage ? stackIndex - 1 : stackIndex;
			const separator = new UnreadSeparatorMessage();
			if (insertionIndex === 0)
			{
				await this.view.pushMessages([separator]);
			}
			else
			{
				await this.view.insertMessages(this.messageIdsStack[insertionIndex - 1], [separator], 'below');
			}

			this.viewMessageCollection[separator.id] = separator;
			this.unreadSeparatorAdded = true;
			this.view.unreadSeparatorAdded = true;
			this.idAfterUnreadSeparatorMessage = firstUnreadStringId;
			this.idBeforeUnreadSeparatorMessage = previousMessageId;
			this.afterUnreadSeparatorMessage = clone(this.getMessage(firstUnreadStringId));
			await this.#updateUnreadSeparatorNeighbors([previousMessageId, firstUnreadStringId]);
		}

		async #updateUnreadSeparatorNeighbors(messageIds)
		{
			const messages = messageIds.map((id) => this.getMessage(id)).filter((message) => message?.id);
			await this.updateMessageList(messages);
		}

		/**
		 * @private
		 * @return {DialoguesModelState}
		 */
		getDialog()
		{
			return this.store.getters['dialoguesModel/getById'](this.dialogId);
		}

		/**
		 * @private
		 * @desc A chat without a recent row keeps its read-later mark on the client alone, so for a
		 * discussion `localMarkedId` is the only mark there is (CONTRACT-UNREAD-01).
		 * @return {number}
		 */
		getMarkedMessageId()
		{
			const dialog = this.getDialog();

			return this.hasLocalMark() ? dialog.localMarkedId : (dialog?.markedId ?? 0);
		}

		/**
		 * @private
		 * @desc The plate of a local mark is the only plate of its feed: the gesture that set the mark
		 * rolled the read boundary back, and that boundary would draw a second plate right next to it.
		 * @return {boolean}
		 */
		hasLocalMark()
		{
			return this.getDialog()?.localMarkedId > 0;
		}

		/**
		 * @private
		 */
		toDateCode(date)
		{
			return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
		}

		/**
		 * @private
		 */
		getSeparator(date)
		{
			const id = `${MessageIdType.templateSeparatorDate}-${this.toDateCode(date)}`;

			return new DateSeparatorMessage(id, date);
		}

		nextTick(callback)
		{
			if (!Type.isFunction(callback))
			{
				throw new TypeError('RecentRenderer.nextTick: callback must be a function');
			}

			this.nextTickCallbackList.push(callback);
		}

		/**
		 * @private
		 */
		doTick()
		{
			this.nextTickCallbackList.forEach((callback) => callback());
			this.nextTickCallbackList = [];
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isHistoryLimitExceeded()
		{
			return DialogHelper.createByModel(this.getDialog())?.isHistoryLimitExceeded;
		}

		/**
		 * @private
		 * @return {PlanLimitsBanner}
		 */
		getPlanLimitMessage()
		{
			const messageBanner = {
				text: MessageComponent.planLimits,
				id: MessageIdType.planLimitBanner,
				authorId: 0,
				message: [],
				files: [],
				attach: [],
				reactions: null,
				params: {
					componentId: MessageComponent.planLimits,
				},
			};

			return this.dialogLocator.get('message-ui-converter').createMessage(messageBanner);
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isHasPlanLimitMessage()
		{
			return this.view.isHasPlanLimitMessage();
		}

		/**
		 * @private
		 * @desc remove the limit banner.
		 * This is necessary due to asynchronous data retrieval and
		 * asynchronous rendering of the native (the native does not have time).
		 * @deprecated
		 * @return {Promise<boolean>}
		 */
		async removePlanLimitMessage()
		{
			logger.log(`${this.constructor.name}.removePlanLimitMessage`);

			return this.view.removeMessagesByIds([MessageIdType.planLimitBanner]);
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isPlanMessageOnTop()
		{
			const topMessage = this.view.getTopMessage();

			return Boolean(topMessage && topMessage.id === MessageIdType.planLimitBanner);
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isHasPrevMorePage()
		{
			const dialog = this.getDialog();

			return dialog && dialog.hasPrevPage;
		}

		/**
		 * @private
		 * @param {Array<Message>} messageList
		 */
		hasUnreadSeparatorIn(messageList)
		{
			return messageList.some((message) => message instanceof UnreadSeparatorMessage);
		}

		/**
		 * @private
		 * @returns {Message|null}
		 */
		getMessageAfterUnreadSeparator()
		{
			const unreadSeparatorIndex = this.view.messageList
				.findIndex((message) => message instanceof UnreadSeparatorMessage)
			;

			if (unreadSeparatorIndex === -1)
			{
				return null;
			}

			return this.view.messageList[unreadSeparatorIndex - 1];
		}

		/**
		 * @private
		 * @return {Promise<boolean>}
		 */
		async pushPlanLimitMessage()
		{
			if (this.isPlanMessageOnTop()) // banner on top stack, do nothing
			{
				return;
			}

			if (this.isHasPlanLimitMessage()) // banner into stack, but on top, remove
			{
				await this.removePlanLimitMessage();
			}

			logger.log(`${this.constructor.name}.pushPlanLimitMessage`);
			await this.view.pushMessages([this.getPlanLimitMessage()]);
			this.sendAnalyticsIsHistoryLimitExceeded(this.dialogId, Analytics.Section.chatHistory);
		}

		/**
		 * @private
		 * @param {DialogId} dialogId
		 * @param {string} section
		 */
		sendAnalyticsIsHistoryLimitExceeded(dialogId, section)
		{
			const dialog = this.getDialog();
			const dialogType = dialog.type;
			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(Analytics.Category.limitBanner)
				.setEvent(Analytics.Event.view)
				.setType(Analytics.Type.limitOfficeChatingHistory)
				.setSection(section)
				.setP1(Analytics.P1[dialogType]);

			analytics.send();
		}

		/**
		 * @private
		 * @param {Array<MessagesModelState>} messageList
		 * @param {Array<Message>} viewMessageList
		 * @return {Array<Message>}
		 */
		insertUnreadSeparator(messageList, viewMessageList)
		{
			const result = [...viewMessageList];
			if (this.hasLocalMark())
			{
				return result;
			}

			let firstUnreadMessageId = null;
			let firstUnreadMessage = null;
			let lastReadMessageId = null;

			const dialogModel = this.getDialog();
			const lastReadMessageIndex = messageList
				.findIndex((message) => dialogModel.lastReadId === message.id)
			;

			if (lastReadMessageIndex === -1)
			{
				for (const message of messageList)
				{
					const messageId = String(message.id);
					if (
						messageId === this.idBeforeUnreadSeparatorMessage
						|| messageId === this.idAfterUnreadSeparatorMessage
						|| message.id <= dialogModel.lastReadId
					)
					{
						lastReadMessageId = messageId;

						continue;
					}

					firstUnreadMessageId = messageId;
					firstUnreadMessage = message;
					break;
				}
			}
			else
			{
				lastReadMessageId = String(dialogModel.lastReadId);

				const firstUnreadIndex = lastReadMessageIndex === messageList.length - 1
					? null
					: lastReadMessageIndex + 1
				;

				firstUnreadMessage = messageList[firstUnreadIndex];
				firstUnreadMessageId = firstUnreadMessage?.id;
			}

			if (Type.isNil(firstUnreadMessageId))
			{
				// Observe the sequence of separators. First unread, after Date separator
				const insertPosition = result[1] instanceof DateSeparatorMessage
					? 2
					: 1
				;
				result.splice(
					insertPosition,
					0,
					this.viewMessageCollection[UnreadSeparatorMessage.getDefaultId()],
				);
				// reassign idBeforeUnreadSeparatorMessage
				if (!Type.isNil(lastReadMessageId))
				{
					this.idBeforeUnreadSeparatorMessage = lastReadMessageId;
				}

				return result;
			}

			firstUnreadMessageId = String(firstUnreadMessageId);
			const index = result.findIndex((message) => message.id === firstUnreadMessageId);
			this.idAfterUnreadSeparatorMessage = firstUnreadMessageId;
			this.afterUnreadSeparatorMessage = firstUnreadMessage;
			if (!Type.isNull(lastReadMessageId))
			{
				this.idBeforeUnreadSeparatorMessage = lastReadMessageId;
			}

			// Observe the sequence of separators. First unread, after Date separator
			const insertPosition = result[index + 1] instanceof DateSeparatorMessage
				? index + 2
				: index + 1
			;
			result.splice(
				insertPosition,
				0,
				this.viewMessageCollection[UnreadSeparatorMessage.getDefaultId()],
			);

			return result;
		}

		/**
		 * @private
		 * @param {Array<MessagesModelState>} messageList
		 * @param {Array<Message>} viewMessageList
		 * @return {Array<Message>}
		 */
		insertMarkedSeparator(messageList, viewMessageList)
		{
			const result = [...viewMessageList];
			const markedId = this.getMarkedMessageId();

			if (markedId === 0 || this.markedSeparatorAdded)
			{
				return result;
			}

			const markedMessageIndex = result.findIndex(
				(message) => Number(message.id) === Number(markedId),
			);

			if (markedMessageIndex === -1)
			{
				return result;
			}

			const insertIndex = (markedMessageIndex + 1 < result.length && result[markedMessageIndex + 1] instanceof DateSeparatorMessage)
				? markedMessageIndex + 2
				: markedMessageIndex + 1;

			const separator = new MarkedSeparatorMessage();
			result.splice(insertIndex, 0, separator);
			this.viewMessageCollection[separator.id] = separator;
			this.markedSeparatorAdded = true;
			this.markedSeparatorMessageId = markedId;

			return result;
		}

		/**
		 * @param {number} markedId
		 * @return {Promise}
		 */
		addMarkedSeparatorDynamic(markedId)
		{
			const operation = this.renderQueuePromise.then(() => this.#addMarkedSeparatorDynamic(markedId));
			this.renderQueuePromise = operation.catch((error) => {
				logger.error('MessageRenderer.addMarkedSeparatorDynamic:', error);
			});

			return operation;
		}

		async #addMarkedSeparatorDynamic(markedId)
		{
			if (this.markedSeparatorAdded && this.markedSeparatorMessageId === markedId)
			{
				return;
			}

			if (this.markedSeparatorAdded)
			{
				await this.#removeMarkedSeparator();
			}

			const markedMessageStringId = String(markedId);
			const stackIndex = this.messageIdsStack.indexOf(markedMessageStringId);
			if (stackIndex === -1)
			{
				return;
			}

			if (this.unreadSeparatorAdded && this.hasLocalMark())
			{
				await this.deleteUnreadSeparator();
			}

			// Observe the sequence of separators. First marked, after Date separator
			const previousItem = this.viewMessageCollection[this.messageIdsStack[stackIndex - 1]];
			const insertionIndex = previousItem instanceof DateSeparatorMessage ? stackIndex - 1 : stackIndex;
			const separator = new MarkedSeparatorMessage();
			if (insertionIndex === 0)
			{
				await this.view.pushMessages([separator]);
			}
			else
			{
				await this.view.insertMessages(this.messageIdsStack[insertionIndex - 1], [separator], 'below');
			}

			this.viewMessageCollection[separator.id] = separator;
			this.messageIdsStack.splice(insertionIndex, 0, separator.id);
			this.markedSeparatorAdded = true;
			this.markedSeparatorMessageId = markedId;
		}

		/**
		 * @return {Promise}
		 */
		removeMarkedSeparator()
		{
			const operation = this.renderQueuePromise.then(() => this.#removeMarkedSeparator());
			this.renderQueuePromise = operation.catch((error) => {
				logger.error('MessageRenderer.removeMarkedSeparator:', error);
			});

			return operation;
		}

		/**
		 * @private
		 */
		async #removeMarkedSeparator()
		{
			if (!this.markedSeparatorAdded)
			{
				return;
			}

			const separatorId = MarkedSeparatorMessage.getDefaultId();
			await this.view.removeMessagesByIds([separatorId]);

			delete this.viewMessageCollection[separatorId];
			this.markedSeparatorMessageId = null;
			const stackIndex = this.messageIdsStack.indexOf(separatorId);
			if (stackIndex !== -1)
			{
				this.messageIdsStack.splice(stackIndex, 1);
			}
			this.markedSeparatorAdded = false;
		}
	}

	module.exports = {
		MessageRenderer,
	};
});
