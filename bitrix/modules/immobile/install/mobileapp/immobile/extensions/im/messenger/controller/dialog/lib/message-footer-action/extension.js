/**
 * @module im/messenger/controller/dialog/lib/message-footer-action
 */
jn.define('im/messenger/controller/dialog/lib/message-footer-action', (require, exports, module) => {
	const { Type } = require('type');
	const { debounce } = require('utils/function');
	const { Haptics } = require('haptics');
	const { FeedbackForm } = require('layout/ui/feedback-form-opener');

	const { EventType, MessageActionType, MessageActionVoteValue } = require('im/messenger/const');
	const { isOnline } = require('device/connection');
	const { CopilotManager } = require('im/messenger/lib/copilot');
	const { DialogHelper, MessageHelper } = require('im/messenger/lib/helper');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { MessageFooterActionService } = require('im/messenger/provider/services/message-footer-action');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	const { ForwardSelector } = require('im/messenger/controller/selector/forward');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('dialog--message-footer-action');

	const FEEDBACK_MESSAGE_MAX_LENGTH = 1000;

	/**
	 * @class MessageFooterActionManager
	 */
	class MessageFooterActionManager
	{
		/** @type {boolean} */
		#isGenerationRunning = false;

		/**
		 * The answer the repeat is being waited for. Remembered because the release of the lock
		 * takes the identifier out of the store, and the panel still has to be rebuilt.
		 *
		 * @type {number|null}
		 */
		#regenerateAnchorMessageId = null;

		/**
		 * @param {Object} options
		 * @param {IServiceLocator<DialogLocatorServices>} options.dialogLocator
		 */
		constructor(options)
		{
			const { dialogLocator } = options;

			this.dialogLocator = dialogLocator;

			/** @type {MessengerCoreStore} */
			this.store = serviceLocator.get('core').getStore();

			/** @type {MessageFooterActionService} */
			this.feedbackService = new MessageFooterActionService();
			this.voteRequests = new Set();

			this.handleLike = debounce(this.handleLike, 500, this, true);
			this.handleDislike = debounce(this.handleDislike, 500, this, true);
		}

		/**
		 * @return {string}
		 */
		get dialogId()
		{
			return this.dialogLocator.get('dialogId');
		}

		/**
		 * @return {DialogView}
		 */
		get view()
		{
			return this.dialogLocator.get('view');
		}

		/**
		 * @return {MessageRenderer}
		 */
		get messageRenderer()
		{
			return this.dialogLocator.get('message-renderer');
		}

		subscribeEvents()
		{
			this.view
				.on(EventType.dialog.actionTap, this.onActionTap)
				.on(EventType.dialog.visibleMessagesChanged, this.#handleVisibleMessagesChanged)
			;
		}

		unsubscribeEvents()
		{
			this.view
				.off(EventType.dialog.actionTap, this.onActionTap)
				.off(EventType.dialog.visibleMessagesChanged, this.#handleVisibleMessagesChanged)
			;
		}

		subscribeStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.on('dialoguesModel/copilotModel/setVote', this.#handleUpdateVote)
				.on('dialoguesModel/update', this.#handleDialogUpdate)
				.on('messagesModel/setChatCollection', this.#handleMessagesUpdate)
				.on('messagesModel/update', this.#handleMessagesUpdate)
			;

			this.#isGenerationRunning = CopilotManager.isGenerationRunning(this.dialogId);
			this.#regenerateAnchorMessageId = this.#regenerateLock?.messageId ?? null;

			// the release could have come while the chat was closed and nobody was subscribed
			void CopilotManager.releaseRegenerateOnGenerationStart(this.dialogId);
		}

		unsubscribeStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.off('dialoguesModel/copilotModel/setVote', this.#handleUpdateVote)
				.off('dialoguesModel/update', this.#handleDialogUpdate)
				.off('messagesModel/setChatCollection', this.#handleMessagesUpdate)
				.off('messagesModel/update', this.#handleMessagesUpdate)
			;
		}

		/**
		 * @param {string} messageId
		 * @param {string} actionId
		 */
		onActionTap = (messageId, actionId) =>
		{
			Haptics.impactLight();

			switch (actionId)
			{
				case MessageActionType.copy:
					this.handleCopy(messageId);
					break;

				case MessageActionType.like:
					this.handleLike(messageId);
					break;

				case MessageActionType.dislike:
					this.handleDislike(messageId);
					break;

				case MessageActionType.regenerate:
					this.handleRegenerate(messageId);
					break;

				case MessageActionType.forward:
					this.handleForward(messageId);
					break;

				default:
					break;
			}
		}

		/**
		 * @param {string} messageId
		 */
		async handleLike(messageId)
		{
			logger.log('MessageFooterActionManager.handleLike', messageId);
			await this.#changeVote(MessageActionVoteValue.like, messageId);
		}

		/**
		 * @param {string} messageId
		 */
		async handleDislike(messageId)
		{
			logger.log('MessageFooterActionManager.handleDislike', messageId);
			await this.#changeVote(MessageActionVoteValue.dislike, messageId);
		}

		async #changeVote(action, messageId)
		{
			const requestKey = String(messageId);
			if (this.voteRequests.has(requestKey))
			{
				return;
			}

			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const previousVote = this.store.getters['dialoguesModel/copilotModel/getVoteByMessageId'](
				this.dialogId,
				Number(messageId),
			);
			if (previousVote?.[action])
			{
				return;
			}

			const activeVote = previousVote?.like
				? MessageActionVoteValue.like
				: (previousVote?.dislike ? MessageActionVoteValue.dislike : null);
			this.voteRequests.add(requestKey);
			let updated = false;
			try
			{
				this.#setVoteActionsDisabled(messageId, true);
				updated = await this.#updateVote(action, messageId);
				if (!updated)
				{
					throw new Error('Vote state is unavailable');
				}

				const response = await this.feedbackService.sendVote(messageId, action);
				if (response?.result !== true)
				{
					throw new Error('Unexpected vote state');
				}
			}
			catch (error)
			{
				if (updated)
				{
					await this.store.dispatch('dialoguesModel/copilotModel/updateVote', {
						dialogId: this.dialogId,
						messageId: Number(messageId),
						vote: activeVote ?? action,
						value: activeVote !== null,
					});
				}
				Notification.showErrorToast();
				logger.warn('MessageFooterActionManager: vote change failed', error);

				return;
			}
			finally
			{
				this.voteRequests.delete(requestKey);
				this.#setVoteActionsDisabled(messageId, false);
			}

			if (action === MessageActionVoteValue.dislike)
			{
				this.#openFeedbackForm(messageId);
			}
		}

		#setVoteActionsDisabled(messageId, disabled)
		{
			const message = this.messageRenderer.viewMessageCollection[messageId];
			if (!Type.isArrayFilled(message?.actions))
			{
				return;
			}
			message.actions = message.actions.map((item) => (
				item.id === MessageActionType.like || item.id === MessageActionType.dislike
					? { ...item, disabled }
					: item
			));
			void this.view.updateMessageById(messageId, message, 'actions');
		}

		/**
		 * The whole life cycle of the repeat command: the lock of the chat replaces the former
		 * debounce, so a second tap is impossible until the answer of the subscriber, the start of
		 * the generation or the upper bound of the waiting releases the lock.
		 *
		 * @param {string} messageId
		 */
		async handleRegenerate(messageId)
		{
			logger.log('MessageFooterActionManager.handleRegenerate', messageId);

			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			if (CopilotManager.isRegenerateLocked(this.dialogId))
			{
				return;
			}

			if (!CopilotManager.isRegenerateAvailable(this.dialogId, messageId))
			{
				return;
			}

			AnalyticsService.getInstance().sendClickRegenerate({ dialogId: this.dialogId, messageId });

			// the panel of this answer is rebuilt by the mutation of the lock, and its color of the
			// waiting comes from there too
			const attemptId = await CopilotManager.lockRegenerate(this.dialogId, messageId);
			if (attemptId === null)
			{
				return;
			}

			this.#anchorRepeatedTurn(messageId);

			let response = null;
			try
			{
				response = await this.feedbackService.sendRegenerate(messageId);
			}
			catch (error)
			{
				logger.error('MessageFooterActionManager.handleRegenerate.catch', error);

				await this.messageRenderer?.cancelRepeatedAnswerRemoval();
				await CopilotManager.releaseRegenerate(this.dialogId, attemptId);
				Notification.showErrorToast();

				return;
			}

			const outcome = CopilotManager.parseRegenerateOutcome(response);
			if (!outcome.release)
			{
				return;
			}

			// a released attempt is a refused one: no answer will be deleted, so nothing is waited for
			await this.messageRenderer?.cancelRepeatedAnswerRemoval();

			const isReleased = await CopilotManager.releaseRegenerate(this.dialogId, attemptId);
			if (isReleased && outcome.showErrorToast)
			{
				// the refusal text of the assistant is shown as it came and is not localized here
				Notification.showErrorToast(outcome.errorText === null ? {} : { message: outcome.errorText });
			}
		}

		/**
		 * A sent question anchors its turn itself: MessageSender scrolls it to the top so the answer
		 * grows under it. The repeat sends nothing, so the anchor is armed here and set by the
		 * renderer when the former answer is deleted - that is the moment the question becomes the
		 * last message again.
		 *
		 * @param {string} answerMessageId
		 */
		#anchorRepeatedTurn(answerMessageId)
		{
			if (!Feature.isCopilotAnimatedScrollSupported)
			{
				return;
			}

			if (!DialogHelper.createByDialogId(this.dialogId)?.isCopilotDirect)
			{
				return;
			}

			this.messageRenderer?.expectRepeatedAnswerRemoval(answerMessageId);
		}

		/**
		 * @param {string} messageId
		 */
		handleCopy(messageId)
		{
			const modelMessage = this.store.getters['messagesModel/getById'](messageId);
			DialogTextHelper.copyToClipboard(
				modelMessage.text,
				{
					parentWidget: this.view.ui,
				},
			);
		}

		/**
		 * @param {string} messageId
		 */
		handleForward(messageId)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const forwardSelector = new ForwardSelector({
				messageIds: [messageId],
				fromDialogId: this.dialogId,
				locator: this.dialogLocator,
			});

			void forwardSelector.open({ parentWidget: this.view.ui });
		}

		/**
		 * The feed reports the visible records on every move of the scroll, while the show of an
		 * answer is reported once for the life of the application. The identifiers already reported
		 * are therefore dropped first: in a settled scroll nothing is left and the display rule of
		 * the whole chat is not built at all.
		 *
		 * @param {{ messageList: Array<{ id: number|string }> }} event
		 */
		#handleVisibleMessagesChanged = ({ messageList = [] }) => {
			if (!this.#isRegenerateWatched)
			{
				return;
			}

			const analyticsService = AnalyticsService.getInstance();
			const newMessageIdList = analyticsService.filterNotShownRegenerateMessageIds(
				messageList.map(({ id }) => id),
			);
			if (newMessageIdList.length === 0)
			{
				return;
			}

			const isRegenerateAvailable = CopilotManager.createRegenerateAvailabilityCheck(this.dialogId);

			newMessageIdList.forEach((messageId) => {
				// the feed reports every visible record, and the panel with the button lives only at
				// an answer of the assistant: a question of a human reports no show
				if (MessageHelper.createById(messageId)?.isCopilot !== true)
				{
					return;
				}

				if (isRegenerateAvailable(messageId))
				{
					analyticsService.sendRegenerateShow({ dialogId: this.dialogId, messageId });
				}
			});
		};

		/**
		 * The record of the dialog is updated on counters, drafts and the typing of the other side,
		 * so the action of the mutation is asked first. Both arming and releasing the lock commit
		 * the same action name.
		 *
		 * @param {MutationPayload<DialoguesUpdateData, DialoguesUpdateActions>} payload
		 */
		#handleDialogUpdate = ({ payload }) => {
			const { actionName } = payload;
			if (actionName !== 'setCopilotGenerationState' && actionName !== 'setCopilotRegenerateLock')
			{
				return;
			}

			// the mutation keeps the identifier as a string, while the dialog may be opened by a number
			if (String(payload.data.dialogId) !== String(this.dialogId))
			{
				return;
			}

			if (!this.#isRegenerateWatched)
			{
				return;
			}

			if (actionName === 'setCopilotRegenerateLock')
			{
				void this.#redrawRegenerateAnchor();

				return;
			}

			void this.#syncRegenerateOnGenerationStateChange();
		};

		/**
		 * The placeholder of a live session is seen through two mutations of the messages model: it
		 * arrives with the collection of the chat and loses its flag with an update of its params.
		 * Both mutations also come on views, reactions and playback ticks, and none of those can
		 * change the state of the generation - only the params of a message can.
		 *
		 * @param {MutationPayload<
		 * MessagesSetChatCollectionData|MessagesUpdateData,
		 * MessagesSetChatCollectionActions|MessagesUpdateActions
		 * >} payload
		 */
		#handleMessagesUpdate = ({ payload }) => {
			if (!this.#isRegenerateWatched)
			{
				return;
			}

			if (!this.#hasOwnChatMessageWithParams(payload.data))
			{
				return;
			}

			void this.#syncRegenerateOnGenerationStateChange();
		};

		/**
		 * @param {MessagesSetChatCollectionData|MessagesUpdateData} mutationData
		 * @return {boolean}
		 */
		#hasOwnChatMessageWithParams(mutationData)
		{
			const chatId = this.store.getters['dialoguesModel/getById'](this.dialogId)?.chatId;
			if (!chatId)
			{
				return false;
			}

			// one mutation carries whole messages, the other identifiers with the fields to merge
			const messageList = Type.isArrayFilled(mutationData.messageList)
				? mutationData.messageList
				: [mutationData]
			;

			return messageList.some((message) => {
				const fields = message.fields ?? message;
				if (!fields.params)
				{
					return false;
				}

				// the raw state answers the chat of a message without building a copy of it
				const messageChatId = fields.chatId
					?? this.store.state.messagesModel.collection[message.id]?.chatId
				;

				return Number(messageChatId) === chatId;
			});
		}

		/**
		 * The manager is created for every open dialog, and the mutations it watches are among the
		 * most frequent ones, so every watcher asks this before doing anything: the repeat exists
		 * only in a one-on-one chat with the assistant.
		 *
		 * @return {boolean}
		 */
		get #isRegenerateWatched()
		{
			if (!Feature.isAiAssistantRegenerateAvailable)
			{
				return false;
			}

			return DialogHelper.createByDialogId(this.dialogId)?.isCopilotDirect === true;
		}

		/**
		 * The generation state drives two things at once: it releases the lock, and it hides the
		 * button by the display rule. The release rebuilds only the answer of the lock, so without a
		 * lock nobody would rebuild the panel and the button would stay on the screen while the
		 * generation runs. Rebuilt are therefore the answers whose drawn panel disagrees with the
		 * rule right now: the button leaves on the start of the generation and comes back on the end.
		 */
		async #syncRegenerateOnGenerationStateChange()
		{
			const isGenerationRunning = CopilotManager.isGenerationRunning(this.dialogId);

			await CopilotManager.releaseRegenerateOnGenerationStart(this.dialogId, isGenerationRunning);

			if (isGenerationRunning === this.#isGenerationRunning)
			{
				return;
			}

			this.#isGenerationRunning = isGenerationRunning;

			await this.#updateFeedbackActions(this.#staleRegenerateMessageIdList);
		}

		/**
		 * @return {string[]} answers whose drawn panel disagrees with the display rule
		 */
		get #staleRegenerateMessageIdList()
		{
			const isRegenerateAvailable = CopilotManager.createRegenerateAvailabilityCheck(this.dialogId);

			return Object.entries(this.messageRenderer.viewMessageCollection)
				.filter(([messageId, message]) => {
					if (!Type.isArrayFilled(message?.actions))
					{
						return false;
					}

					const isDrawn = message.actions.some(
						(action) => action.id === MessageActionType.regenerate,
					);

					return isDrawn !== isRegenerateAvailable(messageId);
				})
				.map(([messageId]) => messageId)
			;
		}

		/**
		 * Both the color of the waiting and the button itself are decided by the panel from the lock,
		 * so every change of the lock has to rebuild the panel of the anchor answer. This is also the
		 * only place that sees the release by the upper bound of the waiting: it comes from a timer
		 * that lives next to CopilotManager and knows nothing about the open dialog.
		 *
		 * @return {Promise<void>}
		 */
		async #redrawRegenerateAnchor()
		{
			const lockedMessageId = this.#regenerateLock?.messageId ?? null;
			const messageId = lockedMessageId ?? this.#regenerateAnchorMessageId;

			this.#regenerateAnchorMessageId = lockedMessageId;

			if (messageId === null)
			{
				return;
			}

			await this.#updateFeedbackActions([messageId]);
		}

		/**
		 * @return {CopilotRegenerateLock|null}
		 */
		get #regenerateLock()
		{
			return this.store.getters['dialoguesModel/getCopilotRegenerateLock'](this.dialogId);
		}

		/**
		 * @param state
		 * @param {MutationPayload<CopilotSetVoteData, CopilotSetVoteActions>} payload
		 */
		#handleUpdateVote = ({ payload }) => {
			const { dialogId, messageId } = payload.data;
			if (dialogId !== this.dialogId)
			{
				return;
			}

			void this.#updateFeedbackActions([messageId]);
		}

		/**
		 * @param {string} messageId
		 */
		#openFeedbackForm(messageId)
		{
			const modelMessage = this.store.getters['messagesModel/getById'](messageId);
			const dialogModel = this.store.getters['dialoguesModel/getById'](this.dialogId);

			const formId = Feature.isBitrixGptV2Available ? 'aiAssistantV2' : 'aiAssistant';

			const extraHiddenFields = {
				message: modelMessage.text.slice(0, FEEDBACK_MESSAGE_MAX_LENGTH),
				chat_id: dialogModel?.chatId ?? 0,
				message_id: modelMessage.id,
				user_id: MessengerParams.getUserId(),
				sending_time: modelMessage.date instanceof Date
					? modelMessage.date.toISOString()
					: String(modelMessage.date),
			};

			const feedbackForm = new FeedbackForm({
				formId,
				senderPage: 'copilot_message',
				extraHiddenFields,
			});
			feedbackForm.openInBackdrop();
		}

		/**
		 * @param {MessageVote} action
		 * @param {number} messageId
		 * @return {boolean}
		 */
		#getVote(action, messageId)
		{
			const vote = this.store.getters['dialoguesModel/copilotModel/getVoteByMessageId'](this.dialogId, Number(messageId));

			return Boolean(vote?.[action]);
		}

		/**
		 * @param {MessageVote} action
		 * @param {number} messageId
		 * @return {Promise<boolean>}
		 */
		#updateVote(action, messageId)
		{
			return this.store.dispatch('dialoguesModel/copilotModel/updateVote', {
				dialogId: this.dialogId,
				messageId: Number(messageId),
				vote: action,
				value: !this.#getVote(action, messageId),
			});
		}

		/**
		 * The whole list goes to the renderer in one call instead of one call per message, and the
		 * caller can wait for the redraw.
		 *
		 * @param {Array<string|number>} messageIdList
		 * @return {Promise<void>}
		 */
		async #updateFeedbackActions(messageIdList)
		{
			const messageList = messageIdList
				.map((messageId) => this.messageRenderer.viewMessageCollection[messageId])
				.filter((message) => Type.isArrayFilled(message?.actions))
			;

			if (messageList.length === 0)
			{
				return;
			}

			await this.messageRenderer.updateViewMessages(messageList);

			messageIdList.forEach((messageId) => {
				if (this.voteRequests.has(String(messageId)))
				{
					this.#setVoteActionsDisabled(messageId, true);
				}
			});
		}
	}

	module.exports = { MessageFooterActionManager };
});
