/**
 * @module im/messenger/provider/pull/message/handler
 */
jn.define('im/messenger/provider/pull/message/handler', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');
	const { clone } = require('utils/object');
	const { PerfPoint } = require('debug/prism');
	const {
		UserRole,
		DialogType,
		EventType,
		AiTasksStatusType,
	} = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { ChatTitle } = require('im/messenger/lib/element/chat-title');
	const { ChatAvatar } = require('im/messenger/lib/element/chat-avatar');
	const { Notifier } = require('im/messenger/lib/notifier');
	const { MuteManager } = require('im/messenger/lib/mute');
	const { DialogHelper, OpenlineHelper } = require('im/messenger/lib/helper');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { parser } = require('im/messenger/lib/parser');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { delay } = require('im/messenger/lib/utils');
	const { MessageDataConverter } = require('im/messenger/lib/converter/data/message');
	const { FileUtils } = require('im/messenger/provider/pull/lib/file');
	const { ChatDataProvider, ReactionDataProvider } = require('im/messenger/provider/data');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { UuidManager } = require('im/messenger/lib/uuid-manager');
	const { BasePullHandler } = require('im/messenger/provider/pull/base');
	const { NewMessageManager } = require('im/messenger/provider/pull/lib/new-message-manager');
	const { InputActionListener } = require('im/messenger/provider/pull/lib/input-action-listener');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { MessageComponent } = require('im/messenger/const');
	const { syncEntryLoader } = require('syncconnector-loader');

	const AUTO_TASK_STATUS_NOT_FOUND_CLEAR_DELAY = 3000;
	const SYNC_PROVIDER = 'Sync';
	const SYNC_CALL_STARTED = 'START';

	// An auto-task status gets a window of its own instead of the 30 seconds every other event of the
	// messenger is held to (`BasePullHandler.interceptEvent`): the operation regularly runs longer than
	// that, and a terminal status dropped as stale leaves the indication to the watchdog instead of the
	// outcome. Mirrors STALE_THRESHOLD_SECONDS of the web (`im.v2.provider.pull/base/handlers/ai`) and
	// the watchdog of the indication manager, which has to be the same window.
	const AI_TASK_STATUS_STALE_THRESHOLD_SECONDS = 90;

	/**
	 * @class MessagePullHandler
	 */
	class MessagePullHandler extends BasePullHandler
	{
		constructor()
		{
			super({ logger: getLoggerWithContext('pull-handler--message-v2', MessagePullHandler) });
			/** @type {Object.<MessageId, Set<UserId>>} */
			this.messageViews = {};
		}

		/**
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessage(params, extra)
		{
			this.#offerSyncAppUpdate(params, extra);
			if (this.interceptEvent(extra))
			{
				return;
			}
			this.logger.info('handleMessage:', params, extra);

			await this.#updateDialog(params);
			await this.#setUsers(params);
			await this.#setFiles(params);
			await this.#setSticker(params);
			this.#checkTimerInputAction(params.dialogId, params.message.senderId);
			this.#showMessageNotify(params, extra, true);
			await this.#processMessage(params);
			await this.#checkMessageParams(params.message);
		}

		/**
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageChat(params, extra)
		{
			this.#offerSyncAppUpdate(params, extra);
			if (this.interceptEvent(extra))
			{
				return;
			}
			this.logger.info('handleMessageChat:', params, extra);

			if (!Feature.isOpenlinesInMessengerAvailable && params.lines)
			{
				return;
			}

			if (OpenlineHelper.isLateFinalizedChatEvent(params))
			{
				this.logger.info('handleMessageChat: skip a late event of a finalized openline chat', params.chatId);

				return;
			}

			await this.#updateDialog(params);
			await this.#setUsers(params);
			await this.#setFiles(params);
			await this.#setSticker(params);
			this.#checkTimerInputAction(params.dialogId, params.message.senderId);
			this.#showMessageNotify(params, extra, false);
			await this.#setCommentInfo(params);
			await this.#processMessage(params);
			await this.#updateCopilot(params);
			await this.updateOpenline(params);
			await this.#checkMessageParams(params.message);
		}

		/**
		 * @param {MessagePullHandlerUpdateParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageUpdate(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleMessageUpdate:', params);

			// #updateMessage checks this as well, but the check has to happen before #setFiles:
			// it preloads previews into the native cache, useless work for a message we do not have
			const message = this.getMessage(params.id);
			if (!message)
			{
				return;
			}

			// the composition the update is applied over: after #updateMessage it is lost
			const previousFileIdList = message.files;

			// ORDER INVARIANT: file entities must reach the model strictly BEFORE the message update.
			// The dialog is subscribed to the message model and not to the file model, so a file
			// arriving after its message never triggers a redraw. Do not reorder these calls.
			if (params.files)
			{
				await this.#setFiles(params);
			}

			await this.#updateMessage(params);

			await this.#deleteDroppedFiles(params, previousFileIdList);
		}

		/**
		 * @param {MessagePullHandlerMessageParamsUpdateParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageParamsUpdate(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleMessageParamsUpdate:', params);

			await this.store.dispatch('messagesModel/updateParams', {
				id: params.id,
				chatId: params.chatId,
				params: params.params,
			});

			if (params.params.CHAT_MESSAGE)
			{
				await this.store.dispatch('commentModel/updateComment', {
					messageId: params.id,
					messageCount: params.params.CHAT_MESSAGE,
				});
			}

			// The plan of a BitrixGPT placeholder comes and goes through the params of the message, so
			// the manager reads it from the model itself.
			this.#getCopilotReasoningManager(params.chatId)?.syncMessage(params.id);
		}

		/**
		 * @param {MessagePullHandlerMessageDeleteV2Params} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageDeleteV2(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleMessageDeleteV2:', params, extra);

			const reasoningManager = this.#getCopilotReasoningManager(params.chatId);
			params.messages.forEach((message) => reasoningManager?.stopMessage(message.id));

			const fullDeletedMessageList = params.messages.filter((message) => message.completelyDeleted);
			const updateMessageList = params.messages.filter((message) => !message.completelyDeleted);

			if (fullDeletedMessageList.length > 0)
			{
				await this.#fullDeleteMessageList(fullDeletedMessageList);

				fullDeletedMessageList.forEach((message) => {
					this.#fullDeletePostMessage(message.id, params.chatId);
				});

				await this.#updateDialogByFullDelete(params);
			}

			if (updateMessageList.length > 0)
			{
				await this.#updateMessageListBySoftDelete(updateMessageList);
			}

			await this.#updateReplyCount(params);
		}

		/**
		 * The number travels only with the events of a discussion chat, so its presence tells the
		 * event apart: the deletion of the root post itself carries no number at all.
		 *
		 * @param {MessagePullHandlerMessageDeleteV2Params} params
		 * @return {Promise<void>}
		 */
		async #updateReplyCount(params)
		{
			if (!Type.isNumber(params.replyCount))
			{
				return;
			}

			const commentInfo = this.store.getters['commentModel/getCommentInfoByCommentChatId'](params.chatId);
			if (!commentInfo)
			{
				return;
			}

			await this.store.dispatch('commentModel/updateComment', {
				messageId: commentInfo.messageId,
				replyCount: params.replyCount,
			});
		}

		/**
		 * @param {AddReactionParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleAddReaction(params, extra)
		{
			this.logger.info('handleAddReaction:', params);
			if (this.#shouldSkipReactionByUuidAndCounters(extra, params))
			{
				return;
			}

			const {
				actualReactions: { reaction: actualReactionsState, usersShort },
				userId,
				reaction,
				dialogId,
			} = params;

			actualReactionsState.ownReactions = [];

			actualReactionsState.reactionUsers = this.#addUserIdToReactionsUserCollection(
				actualReactionsState.messageId,
				reaction,
				userId,
			);

			if (String(MessengerParams.getUserId()) === String(userId))
			{
				actualReactionsState.ownReactions = [reaction];
			}

			if (Type.isStringFilled(dialogId))
			{
				actualReactionsState.dialogId = dialogId;
			}

			this.#updateAnchor(dialogId, params)
				.catch((err) => this.logger.error('handleAddReaction.updateAnchor.catch err:', err));

			const message = this.getMessage(actualReactionsState.messageId);
			if (!message)
			{
				try
				{
					const reactionDataProvider = new ReactionDataProvider();
					reactionDataProvider.setToSource(
						ReactionDataProvider.source.database,
						actualReactionsState,
					)
						.catch((error) => this.logger.error('handleAddReaction ReactionDataProvider.setToSource catch:', error));

				}
				catch (error)
				{
					this.logger.error(
						'handleAddReaction ReactionDataProvider.setToSource catch:',
						error,
					);
				}

				return;
			}

			await this.store.dispatch('messagesModel/updateReactionState', {
				id: message.id,
				fields: {
					reactionsViewed: false,
					lastReactionId: reaction,
				},
			});

			await this.store.dispatch('usersModel/addShort', usersShort);
			await this.store.dispatch('messagesModel/reactionsModel/setFromPullEvent', {
				usersShort,
				reactions: [actualReactionsState],
			});
		}

		/**
		 * @param {DeleteReactionParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleDeleteReaction(params, extra)
		{
			this.logger.info('handleDeleteReaction:', params);
			if (this.#shouldSkipReactionByUuidAndCounters(extra, params))
			{
				return;
			}

			const {
				actualReactions: { reaction: actualReactionsState, usersShort },
				dialogId,
				reaction,
				userId,
			} = params;

			actualReactionsState.ownReactions = [];

			const message = this.getMessage(actualReactionsState.messageId);
			if (!message)
			{
				try
				{
					const reactionDataProvider = new ReactionDataProvider();
					reactionDataProvider.deleteFromSource(
						ReactionDataProvider.source.database,
						actualReactionsState,
					)
						.catch((error) => this.logger.error('handleDeleteReaction ReactionDataProvider.deleteFromSource catch:', error));

				}
				catch (error)
				{
					this.logger.error(
						'handleDeleteReaction ReactionDataProvider.deleteFromSource catch:',
						error,
					);
				}

				return;
			}

			if (Type.isStringFilled(dialogId))
			{
				actualReactionsState.dialogId = dialogId;
			}

			actualReactionsState.reactionUsers = this.#removeUserIdFromReactionsUserCollection(
				actualReactionsState.messageId,
				reaction,
				userId,
			);

			await this.store.dispatch('messagesModel/updateReactionState', {
				id: message.id,
				fields: {
					reactionsViewed: true,
					lastReactionId: '',
				},
			});

			await this.store.dispatch('messagesModel/reactionsModel/setFromPullEvent', {
				usersShort,
				reactions: [actualReactionsState],
			});
		}

		/**
		 * @param {ReadMessageParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleReadMessage(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleReadMessage:', params);

			if (UuidManager.getInstance().hasActionUuid(extra.action_uuid))
			{
				this.logger.info('handleReadMessage: we already locally processed this action');
				UuidManager.getInstance().removeActionUuid(extra.action_uuid);

				return;
			}

			await this.#readMessage(params);
		}

		/**
		 * @param {ReadMessageParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleReadMessageChat(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleReadMessageChat:', params);

			if (UuidManager.getInstance().hasActionUuid(extra.action_uuid))
			{
				this.logger.info('handleReadMessageChat: we already locally processed this action');
				UuidManager.getInstance().removeActionUuid(extra.action_uuid);

				return;
			}

			await this.#readMessage(params);
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleReadMessageOpponent(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			if (params.userId === MessengerParams.getUserId())
			{
				this.logger.warn('handleReadMessageOpponent: skip read by current user', params);

				return;
			}

			this.logger.info('handleReadMessageOpponent:', params);

			await this.#readMessageChatOpponent(params);
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleReadMessageChatOpponent(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			if (params.userId === MessengerParams.getUserId())
			{
				this.logger.warn(
					'handleReadMessageChatOpponent: skip read by current user',
					params,
				);

				return;
			}

			this.logger.info('handleReadMessageChatOpponent:', params);

			await this.#readMessageChatOpponent(params);
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleUnreadMessageOpponent(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleUnreadMessageOpponent:', params);

			await this.#updateMessageStatus(params);
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 * @param {PullExtraParams} extra
		 */
		async handleUnreadMessageChatOpponent(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleUnreadMessageChatOpponent:', params);

			await this.#updateMessageStatus(params);
		}

		/**
		 * @param {MessagePullHandlerPinAddParams} params
		 * @param {PullExtraParams} extra
		 */
		handlePinAdd(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.#setUsers(params)
				.catch((error) => {
					this.logger.error('ChatMessagePullHandler.handlePinAdd set users error', error);
				})
			;
			this.#setFiles(params)
				.catch((error) => {
					this.logger.error('ChatMessagePullHandler.handlePinAdd set files error', error);
				})
			;

			this.store.dispatch('messagesModel/pinModel/set', {
				pin: params.pin,
				messages: params.additionalMessages,
			})
				.catch((error) => {
					this.logger.error('handlePinAdd set pin error', error);
				})
			;
		}

		/**
		 * @param {MessagePullHandlerPinDeleteParams} params
		 * @param {PullExtraParams} extra
		 */
		handlePinDelete(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.store.dispatch('messagesModel/pinModel/delete', {
				chatId: params.chatId,
				messageId: params.messageId,
			})
				.catch((error) => {
					this.logger.error('handlePinDelete delete pin error', error);
				})
			;
		}

		/**
		 * The event is addressed to the owner of the mark alone (CONTRACT-EVENT-01), so it lands in the
		 * personal set only: the shared collection stays untouched and nobody is scrolled to the message.
		 *
		 * @param {MessagePullHandlerPersonalPinAddParams} params
		 * @param {PullExtraParams} extra
		 */
		handlePersonalPinAdd(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			// boundary of the personal pin switch (CONTRACT-FEAT-01): with the flag down the event does
			// not reach the personal set
			if (!Feature.isPersonalPinAvailable)
			{
				return;
			}

			this.logger.info('handlePersonalPinAdd:', params);

			this.#setUsers(params)
				.catch((error) => {
					this.logger.error('handlePersonalPinAdd set users error', error);
				})
			;
			this.#setFiles(params)
				.catch((error) => {
					this.logger.error('handlePersonalPinAdd set files error', error);
				})
			;

			this.store.dispatch('messagesModel/personalPinModel/set', {
				pin: params.personalPin,
				messages: params.additionalMessages,
			})
				.catch((error) => {
					this.logger.error('handlePersonalPinAdd set personal pin error', error);
				})
			;
		}

		/**
		 * The event comes for two reasons - the owner dropping the mark and the cascade of a deleted
		 * message - and both leave the same way: by the message of the mark, so the row of the local
		 * base goes along with the record of the model.
		 *
		 * @param {MessagePullHandlerPersonalPinDeleteParams} params
		 * @param {PullExtraParams} extra
		 */
		handlePersonalPinDelete(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			// boundary of the personal pin switch (CONTRACT-FEAT-01)
			if (!Feature.isPersonalPinAvailable)
			{
				return;
			}

			this.logger.info('handlePersonalPinDelete:', params);

			this.store.dispatch('messagesModel/personalPinModel/delete', {
				chatId: params.chatId,
				messageId: params.messageId,
			})
				.catch((error) => {
					this.logger.error('handlePersonalPinDelete delete personal pin error', error);
				})
			;
		}

		/**
		 * @param {MessagePullHandleAutoTaskStatus} params
		 * @param {PullExtraParams} extra
		 */
		async handleAutoTaskStatus(params, extra)
		{
			if (this.#isAutoTaskStatusStale(extra))
			{
				return;
			}

			// The staleness of this event has just been judged by its own window, so the base check is
			// asked for the sync interception alone.
			if (this.interceptEvent(extra, { ignoreServerTimeAgoCheck: true }))
			{
				return;
			}

			this.logger.info('handleAutoTaskStatus:', params);

			// The channel cut-off needs a chat to look at, and the event may carry none: chatId is null
			// exactly on the terminal refusal, when the source message was hard-deleted before the model
			// answered. Dropping such an event would hand the indication over to the watchdog instead of
			// the refusal frame, so an event without a chat goes on to the anchor correlation below.
			if (params.chatId)
			{
				const dialogHelper = DialogHelper.createByChatId(params.chatId);
				if (dialogHelper?.isChannel)
				{
					this.logger.warn('handleAutoTaskStatus skipped by message from channel:', params);

					return;
				}
			}

			// The operation of the per-message track is correlated by the anchor before any chat check:
			// the manager lives in the locator of its own dialog and its active anchor is unique, while
			// the event that carries the outcome may have no chat to compare at all.
			if (this.#handleAutoTaskIndicationStatus(params))
			{
				return;
			}

			if (!params.chatId)
			{
				this.logger.log('handleAutoTaskStatus skipped: chatless event outside a tracked operation', params);

				return;
			}

			// The legacy per-bubble visual state serves every event the indication manager did not take:
			// a build without the message-level indication, or a dialog of the event that is not open.
			// It is the track that draws the automatic task made out of a voice or a video note.
			try
			{
				const payloadParams = {
					id: params.messageId,
					fields: {
						visualState: { aiTaskStatus: params.status, type: params.type },
					},
				};

				await this.store.dispatch('messagesModel/updateVisualState', payloadParams);
			}
			catch (error)
			{
				this.logger.error(
					'#handleAutoTaskStatus.messagesModel/updateVisualState.catch:',
					error,
				);
			}

			if (params.status === AiTasksStatusType.notFound)
			{
				// Wait before clearing the "not found" visual state,
				// because no more pull events will arrive and otherwise this state would remain indefinitely.
				await delay(AUTO_TASK_STATUS_NOT_FOUND_CLEAR_DELAY);

				const payloadParams = {
					id: params.messageId,
					fields: {
						visualState: { aiTaskStatus: null },
					},
				};

				await this.store.dispatch('messagesModel/updateVisualState', payloadParams);
			}
		}

		/**
		 * The entry of Sync decides by itself whether a fresh card of a call of Sync offers this build an update of
		 * the application (spec syncconnector 2026-11-12). It goes before the interception: the card is not written to
		 * the model here, and its freshness is judged by Sync. Only a card "the call started" can offer it, so other
		 * cards of Sync leave the loader alone. A build that cannot load the entry has no event of its availability,
		 * so every such card makes a new attempt; failures of the entry never reach the pull.
		 *
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 * @return {void}
		 */
		#offerSyncAppUpdate(params, extra)
		{
			const messageParams = params?.message?.params;
			if (
				messageParams?.COMPONENT_ID !== MessageComponent.call
				|| messageParams?.COMPONENT_PARAMS?.provider !== SYNC_PROVIDER
				|| messageParams?.COMPONENT_PARAMS?.messageType !== SYNC_CALL_STARTED
			)
			{
				return;
			}

			void syncEntryLoader.requestOnEvent()
				.then((entry) => {
					if (typeof entry?.offerAppUpdateByCallCard === 'function')
					{
						return entry.offerAppUpdateByCallCard(params, extra);
					}

					return false;
				})
				.catch(() => {})
			;
		}

		/**
		 * @desc Whether the status arrived too late for its outcome to be worth drawing. The window is
		 * the one of the AI task and not the shared one, so the age is judged here.
		 * @param {PullExtraParams} extra
		 * @return {boolean}
		 */
		#isAutoTaskStatusStale(extra)
		{
			return (
				Type.isNumber(extra?.server_time_ago)
				&& extra.server_time_ago > AI_TASK_STATUS_STALE_THRESHOLD_SECONDS
			);
		}

		/**
		 * @desc Per-message indication track: the frame of the operation is drawn around the source
		 * messages themselves. Once the dialog of the event has a manager, the event is served by it and
		 * by nothing else - whether the manager applies the status, adopts it as an operation of its own
		 * (the automatic task of a voice or a video note is announced by pull alone) or drops it as an
		 * event it has nowhere to put. A dropped event goes no further either: the legacy visual state
		 * would otherwise light the message the manager has just refused to draw a frame around.
		 * @param {MessagePullHandleAutoTaskStatus} params
		 * @return {boolean} whether the event belongs to the indication track
		 */
		#handleAutoTaskIndicationStatus(params)
		{
			const aiTaskIndicationManager = this.#getAiTaskIndicationManager(params.chatId, params.messageId);
			if (!aiTaskIndicationManager)
			{
				return false;
			}

			// The flag comes with the completion status only; every other status has no such key at all,
			// and its absence means an ordinary outcome - hence the strict comparison instead of a cast.
			const isApplied = aiTaskIndicationManager.applyStatus(
				params.status,
				params.messageId,
				params.isPartial === true,
			);

			this.logger.log('#handleAutoTaskIndicationStatus:', params, { isApplied });

			return true;
		}

		/**
		 * @desc Indication manager that owns the event. Several dialogs may be open at once - comments, a
		 * nested chat, a chat by link - so the stack is walked instead of taking the topmost dialog: an
		 * addressed event goes to the manager of its own chat, while the terminal refusal carries no chat
		 * at all and the anchor of the tracked operation stays the only handle. Absent on builds without
		 * the native indication capability, where the legacy visual state stays the only track.
		 * @param {?number} chatId
		 * @param {number} anchor
		 * @return {?AiTaskIndicationManager}
		 */
		#getAiTaskIndicationManager(chatId, anchor)
		{
			const dialogManager = serviceLocator.get('dialog-manager');
			if (!dialogManager)
			{
				return null;
			}

			let index = 0;
			let dialog = dialogManager.getOpenDialogByIndex(index);
			while (dialog)
			{
				const manager = dialog.locator?.get('ai-task-indication-manager') ?? null;
				const isManagerOfEvent = chatId
					? Number(dialog.getChatId()) === Number(chatId)
					: manager?.isActive(anchor) === true;

				if (isManagerOfEvent)
				{
					return manager;
				}

				index += 1;
				dialog = dialogManager.getOpenDialogByIndex(index);
			}

			return null;
		}

		/**
		 * @desc Several dialogs may be open at once - comments, a nested chat, a chat by link - so the
		 * fact goes to the manager of this chat and not to the manager of the topmost dialog.
		 * @param {number} chatId
		 * @return {?CopilotReasoningManager}
		 */
		#getCopilotReasoningManager(chatId)
		{
			const dialogManager = serviceLocator.get('dialog-manager');
			if (!dialogManager)
			{
				return null;
			}

			let index = 0;
			let dialog = dialogManager.getOpenDialogByIndex(index);
			while (dialog)
			{
				if (Number(dialog.getChatId()) === Number(chatId))
				{
					return dialog.locator?.get('copilot-reasoning-manager') ?? null;
				}

				index += 1;
				dialog = dialogManager.getOpenDialogByIndex(index);
			}

			return null;
		}

		/**
		 * @param {{ messageId: number, text: string, element: object, files?: Array<RawFile> }} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageBlockElementAppend(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleMessageBlockElementAppend:', params);

			await this.#setFiles(params);

			const { messageId, element, text, files } = params;

			await this.store.dispatch('messagesModel/blockModel/appendElement', {
				messageId,
				element,
				text,
				files: files?.map((file) => file.id),
			});
		}

		/**
		 * @param {{ messageId: number, text: string, elementId: string, element: object, files?: Array<RawFile> }} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageBlockElementUpdate(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleMessageBlockElementUpdate:', params);

			await this.#setFiles(params);

			const { messageId, elementId, element, text, files } = params;

			await this.store.dispatch('messagesModel/blockModel/updateElement', {
				messageId,
				elementId,
				element,
				text,
				files: files?.map((file) => file.id),
			});
		}

		/**
		 * @param {{ messageId: number, text: string, elementId: string }} params
		 * @param {PullExtraParams} extra
		 */
		async handleMessageBlockElementDelete(params, extra)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			this.logger.info('handleMessageBlockElementDelete:', params);

			const { messageId, elementId, text } = params;

			await this.store.dispatch('messagesModel/blockModel/deleteElement', {
				messageId,
				elementId,
				text,
			});
		}

		/**
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 * @return {NewMessageManager}
		 */
		getNewMessageManager(params, extra = {})
		{
			return new NewMessageManager(params, extra);
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {?DialoguesModelState}
		 */
		getDialog(dialogId)
		{
			return this.store.getters['dialoguesModel/getById'](dialogId);
		}

		/**
		 * An event never carries the name of the discussion a fragment was forwarded from: the server
		 * resolves that name only when the feed is read. Blanking the name belongs to a feed read alone,
		 * so an event arriving without it keeps the name the client already has.
		 *
		 * @param {MessageId} storedMessageId
		 * @param {RawMessage} message
		 * @return {RawMessage}
		 */
		withKnownForwardTitle(storedMessageId, message)
		{
			if (!Type.isPlainObject(message.forward) || Type.isStringFilled(message.forward.chatTitle))
			{
				return message;
			}

			const storedMessage = this.store.getters['messagesModel/getById'](storedMessageId);
			const knownTitle = storedMessage?.forward?.chatTitle;
			if (!Type.isStringFilled(knownTitle))
			{
				return message;
			}

			return { ...message, forward: { ...message.forward, chatTitle: knownTitle } };
		}

		/**
		 * @param {MessageId} messageId
		 * @return {MessagesModelState|null}
		 */
		getMessage(messageId)
		{
			const message = this.store.getters['messagesModel/getById'](messageId);
			if (!('id' in message))
			{
				return null;
			}

			return clone(message);
		}

		/**
		 * @param {DialogId} id
		 * @return {?RecentModelState}
		 */
		getRecent(id)
		{
			return this.store.getters['recentModel/getById'](id);
		}

		/**
		 * @param {number} ownerId
		 * @return {boolean}
		 */
		isCurrentUserOwner(ownerId)
		{
			const currentUserId = MessengerParams.getUserId();

			return currentUserId === ownerId;
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 */
		async #readMessageChatOpponent(params)
		{
			await this.#updateMessageViewedByOthers(params);
			await this.#updateMessageStatus(params);
			await this.#updateChatLastMessageViews(params);
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 */
		async #updateMessageViewedByOthers(params)
		{
			await this.store.dispatch('messagesModel/setViewedByOthers', { messageIds: params.viewedMessages });

			// The model raises the flag once, so the second and every next viewer of the message
			// change nothing and leave the subscribers of the store without a single mutation.
			// Whoever counts every viewer - the audience row of an open message menu - reads this fact.
			MessengerEmitter.emit(EventType.message.viewedByOthers, {
				dialogId: params.dialogId,
				messageIds: params.viewedMessages,
			});
		}

		/**
		 * @param {ReadMessageOpponentParams} params
		 */
		async #updateMessageStatus(params)
		{
			const dialogId = params.dialogId;
			const userId = params.userId;

			const recentItem = this.getRecent(dialogId);
			if (!recentItem)
			{
				return;
			}

			if (params.chatMessageStatus && params.chatMessageStatus !== recentItem.message.status)
			{
				await this.store.dispatch('recentModel/update', [{
					id: dialogId,
					message: {
						status: params.chatMessageStatus,
					},
					lastActivityDate: recentItem.lastActivityDate,
				}]);
			}

			const user = clone(this.store.getters['usersModel/getById'](userId));
			if (!user)
			{
				return;
			}

			await this.store.dispatch('usersModel/update', [
				{
					id: userId,
					idle: false,
					lastActivityDate: new Date(params.date),
				},
			]);
		}

		/**
		 * @desc Update views a message in dialog model store
		 * @param {ReadMessageOpponentParams} params - pull event
		 */
		async #updateChatLastMessageViews(params)
		{
			const dialogModelState = this.getDialog(params.dialogId);
			if (!dialogModelState)
			{
				return;
			}

			const isLastMessage = params.viewedMessages.includes(dialogModelState.lastMessageId);
			if (!isLastMessage)
			{
				return;
			}

			const hasFirstViewer = Boolean(dialogModelState.lastMessageViews?.firstViewer);
			if (hasFirstViewer)
			{
				const isDialog = DialogHelper.isDialogId(params.dialogId);
				const hasViewerByUserId = this.#checkMessageViewsRegistry(
					params.userId,
					dialogModelState.lastMessageId,
				);
				if (isDialog && !hasViewerByUserId)
				{
					try
					{
						await this.store.dispatch('dialoguesModel/incrementLastMessageViews', {
							dialogId: params.dialogId,
						});

						this.#updateMessageViewsRegistry(params.userId, dialogModelState.lastMessageId);
					}
					catch (error)
					{
						this.logger.error(
							'#updateChatLastMessageViews.dialoguesModel/incrementLastMessageViews.catch:',
							error,
						);
					}
				}

				return;
			}

			if (params.userId)
			{
				try
				{
					await this.store.dispatch('dialoguesModel/setLastMessageViews', {
						dialogId: params.dialogId,
						fields: {
							userId: params.userId,
							userName: params.userName,
							date: params.date,
							messageId: dialogModelState.lastMessageId,
						},
					});

					this.#updateMessageViewsRegistry(params.userId, dialogModelState.lastMessageId);
				}
				catch (error)
				{
					this.logger.error(
						'#updateChatLastMessageViews.dialoguesModel/setLastMessageViews.catch:',
						error,
					);
				}
			}
		}

		/**
		 * @param {UserId} userId
		 * @param {MessageId} messageId
		 * @return {boolean}
		 */
		#checkMessageViewsRegistry(userId, messageId)
		{
			return Boolean(this.messageViews[messageId]?.has(userId));
		}

		/**
		 * @param {UserId} userId
		 * @param {MessageId} messageId
		 */
		#updateMessageViewsRegistry(userId, messageId)
		{
			if (!this.messageViews[messageId])
			{
				this.messageViews[messageId] = new Set();
			}

			this.messageViews[messageId].add(userId);
		}

		/**
		 * @param {ReadMessageParams} params
		 */
		async #readMessage(params)
		{
			await this.store.dispatch('messagesModel/readMessages', {
				chatId: params.chatId,
				messageIds: params.viewedMessages,
				// Exact read (Feed->IM): clear unread for exactly the given ids, no sweep up to max(ID).
				// Without the flag (normal read) — prior behavior.
				exact: params.exact,
			});
		}

		/**
		 * @param {MessageId} messageId
		 * @param {number} chatId
		 */
		async #fullDeletePostMessage(messageId, chatId)
		{
			const commentInfo = this.store.getters['commentModel/getByMessageId'](messageId);
			if (commentInfo)
			{
				await this.store.dispatch('commentModel/deleteCommentByMessageId', {
					messageId,
					channelChatId: chatId,
				});

				try
				{
					const chatProvider = new ChatDataProvider();
					await chatProvider.delete({ dialogId: commentInfo.dialogId });
				}
				catch (error)
				{
					this.logger.error(
						'#fullDeletePostMessage delete comment chat error',
						error,
					);
				}

				MessengerEmitter.emit(EventType.dialog.external.delete, {
					dialogId: commentInfo.dialogId,
					shouldShowAlert: true,
					chatType: DialogType.comment,
					shouldSendDeleteAnalytics: true,
				});
			}
		}

		/**
		 * @param {Array<DeleteV2MessageObject>} messageList
		 */
		async #fullDeleteMessageList(messageList)
		{
			const idList = messageList.map((message) => message.id);

			await this.store.dispatch('messagesModel/deleteByIdList', { idList });
		}

		/**
		 * @param {MessagePullHandlerMessageDeleteV2Params|MessagePullHandlerMessageDeleteCompleteParams} params
		 */
		async #updateDialogByFullDelete(params)
		{
			const dialogItem = this.getDialog(params.dialogId);
			if (!dialogItem)
			{
				return;
			}

			const fieldsCount = {
				// counter: params.counter,
			};
			if (params.lastMessageViews?.countOfViewers
				&& (params.lastMessageViews.countOfViewers !== dialogItem.lastMessageViews.countOfViewers))
			{
				fieldsCount.lastMessageId = params.newLastMessage.id;
				fieldsCount.lastId = dialogItem.lastReadId === dialogItem.lastMessageId
					? params.newLastMessage.id : dialogItem.lastReadId;

				const fieldsViews = {
					...params.lastMessageViews.firstViewers[0],
					messageId: params.lastMessageViews.messageId,
					countOfViewers: params.lastMessageViews.countOfViewers,
				};

				await this.store.dispatch('dialoguesModel/setLastMessageViews', {
					dialogId: params.dialogId,
					fields: fieldsViews,
				});
			}

			await this.store.dispatch('dialoguesModel/update', {
				dialogId: params.dialogId,
				fields: fieldsCount,
			});
		}

		/**
		 * @param {Array<DeleteV2MessageObject>} messageList
		 */
		async #updateMessageListBySoftDelete(messageList)
		{
			const preparedMessageList = messageList.map((message) => {
				return { ...message, text: Loc.getMessage('IMMOBILE_MESSENGER_COMMON_MESSAGE_DELETED') };
			});

			await this.store.dispatch('messagesModel/updateList', {
				messageList: preparedMessageList,
			});
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<any>}
		 */
		async #updateDialog(params)
		{
			const dialog = this.getDialog(params.dialogId);
			if (!dialog)
			{
				return this.#addDialog(params);
			}

			const dialogFieldsToUpdate = {};
			const chat = params.chat[params.chatId];

			if (params.message.id > dialog.lastMessageId)
			{
				dialogFieldsToUpdate.lastMessageId = params.message.id;
			}

			if (params.message.senderId === MessengerParams.getUserId() && params.message.id > dialog.lastReadId)
			{
				dialogFieldsToUpdate.lastId = params.message.id;
			}

			if (this.getNewMessageManager(params).isOpenLineChat())
			{
				dialogFieldsToUpdate.owner = chat.owner;
			}

			const canApplyChatName = dialog.type !== DialogType.copilot
				|| this.store.getters['dialoguesModel/copilotModel/canApplyDefaultTitle'](params.dialogId);
			if (canApplyChatName && Type.isStringFilled(chat?.name) && dialog.name !== chat.name)
			{
				dialogFieldsToUpdate.name = chat.name;
			}

			if (this.isCurrentUserOwner(dialog.owner))
			{
				dialogFieldsToUpdate.role = UserRole.owner;
			}

			if (Object.keys(dialogFieldsToUpdate).length > 0)
			{
				await this.store.dispatch('dialoguesModel/update', {
					dialogId: params.dialogId,
					fields: dialogFieldsToUpdate,
				});

				return this.store.dispatch('dialoguesModel/clearLastMessageViews', {
					dialogId: params.dialogId,
				});
			}

			return false;
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<any>}
		 */
		async #addDialog(params)
		{
			if (DialogHelper.isChatId(params.dialogId))
			{
				if (!params.users)
				{
					return false;
				}
				/** @type {UsersModelState} */
				const opponent = params.users[params.dialogId];

				return this.store.dispatch('dialoguesModel/set', {
					dialogId: params.dialogId,
					type: DialogType.user,
					name: opponent.name,
					avatar: opponent.avatar,
					color: opponent.color,
					chatId: params.chatId,
					messagesAutoDeleteDelay: params.messagesAutoDeleteConfigs?.[0]?.delay ?? 0,
				});
			}

			if (!params.chat)
			{
				return false;
			}

			const chatData = params.chat[params.chatId];
			const dialog = {
				...chatData,
				dialogId: params.dialogId,
				chatId: params.chatId,
			};

			if (this.isCurrentUserOwner(chatData.owner))
			{
				dialog.role = UserRole.owner;
			}

			return this.store.dispatch('dialoguesModel/set', dialog);
		}

		/**
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 * @param {boolean} isChatDirect
		 */
		#showMessageNotify(params, extra, isChatDirect)
		{
			if (extra.is_shared_event)
			{
				return;
			}

			const messageWithoutNotification = !params.notify || params.message?.params?.NOTIFY === 'N';
			if (messageWithoutNotification)
			{
				return;
			}

			if (params.chat?.[params.chatId]?.type === DialogType.comment)
			{
				return;
			}
			const dialogId = params.dialogId;
			const dialogStateModel = this.getDialog(dialogId);
			const currentUserId = MessengerParams.getUserId();
			const senderId = params.message.senderId;

			if (extra && extra.server_time_ago <= 5
				&& senderId !== currentUserId
				&& dialogStateModel && !MuteManager.isMuted(dialogId)
			)
			{
				const title = ChatTitle.createFromDialogId(dialogId).getTitle();
				const avatar = ChatAvatar.createFromDialogId(dialogId).getMessageAvatarProps();
				const hideUserNamePrefix = isChatDirect
					? Number(senderId) === Number(dialogId)
					: false
				;
				const text = this.#prepareMessageNotifyText(params, extra, hideUserNamePrefix);

				Notifier.notify({
					dialogId,
					title,
					text,
					avatar: avatar.uri,
					recentConfig: params.recentConfig,
				}).catch((error) => {
					this.logger.error('#showMessageNotify catch:', error);
				});
			}
		}

		/**
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 * @param {boolean} [isChatDirect=false]
		 * @return {string}
		 */
		#prepareMessageNotifyText(params, extra, isChatDirect = false)
		{
			const senderId = params.message.senderId;

			const userName = ChatTitle.createFromDialogId(senderId).getTitle();
			const simplifiedMessageText = this.#getSimplifiedText(params, extra);

			return isChatDirect
				? simplifiedMessageText
				: (userName ? `${userName}: ` : '') + simplifiedMessageText
			;
		}

		/**
		 * @param {MessageAddParams} params
		 * @param {PullExtraParams} extra
		 */
		#getSimplifiedText(params, extra)
		{
			const { message } = params;
			if (Type.isPlainObject(message.params?.STICKER_PARAMS))
			{
				return parser.simplify({
					text: message.text,
					sticker: true,
				});
			}

			const messageManager = this.getNewMessageManager(params, extra);
			const messageText = messageManager.getPurifyMessageText();

			return parser.simplify({
				text: messageText,
			});
		}

		/**
		 * @param {object} additionalEntities
		 */
		async #processAdditionalEntities(additionalEntities)
		{
			if (Type.isObject(additionalEntities))
			{
				if (Type.isArrayFilled(additionalEntities?.users))
				{
					await this.#setUsers(additionalEntities);
				}

				if (Type.isArrayFilled(additionalEntities?.files))
				{
					await this.#setFiles(additionalEntities);
				}

				if (Type.isArrayFilled(additionalEntities?.messages))
				{
					await this.#setAdditionalMessages(additionalEntities);
				}
			}
		}

		/**
		 * @param {MessageAddParams|MessagePullHandlerPinAddParams} params
		 * @return {Promise<any>}
		 */
		async #setUsers(params)
		{
			if (!params.users)
			{
				return false;
			}

			return this.store.dispatch('usersModel/set', Object.values(params.users));
		}

		/**
		 * @param {MessageAddParams|MessagePullHandlerPinAddParams|MessagePullHandlerUpdateParams} params
		 * @return {Promise<any>}
		 */
		async #setFiles(params)
		{
			return FileUtils.setFiles(params);
		}

		/**
		 * Stores original message bodies from additionalEntities.messages (DTO-01 payload).
		 * Used to pre-populate the quote/reply source so the quote block can be rendered
		 * without waiting for a full dialog reload when the original arrives after the reply.
		 *
		 * Idempotent: if a message is already present in the store (e.g. loaded from a full
		 * dialog load or a previous pull), it is left untouched — a short popup payload must
		 * not overwrite a richer one (AC-031).
		 *
		 * Only one level of nesting is stored (the direct original); no recursion.
		 *
		 * @param {{ messages: Array<object> }} params
		 * @return {Promise<void>}
		 */
		async #setAdditionalMessages(params)
		{
			if (!Type.isArrayFilled(params.messages))
			{
				return;
			}

			const messagesToStore = params.messages.filter((message) => {
				const id = message?.id ?? message?.templateId;
				if (!id)
				{
					return false;
				}

				const existing = this.store.getters['messagesModel/getById'](id);

				return !('id' in existing);
			});

			if (!Type.isArrayFilled(messagesToStore))
			{
				return;
			}

			const point = new PerfPoint('IM Reply With Media', 'setAdditionalMessages').start();
			try
			{
				await this.store.dispatch('messagesModel/store', messagesToStore);
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<any>}
		 */
		async #setSticker(params)
		{
			if (Type.isArrayFilled(params.stickers))
			{
				await this.store.dispatch('stickerPackModel/addStickers', {
					stickers: params.stickers,
				});
			}

			if (!Type.isPlainObject(params.message.params?.STICKER_PARAMS))
			{
				return false;
			}

			if (params.message.senderId !== MessengerParams.getUserId())
			{
				return false;
			}

			/** @type {FullStickerData} */
			const stickerParams = params.message.params.STICKER_PARAMS;

			return this.store.dispatch('stickerPackModel/addRecentSticker', stickerParams);
		}

		/**
		 * @desc Check is having input timer by user and stop it
		 * @param {string} dialogId
		 * @param {number} userId
		 */
		#checkTimerInputAction(dialogId, userId)
		{
			if (MessengerParams.getUserId() === userId)
			{
				return;
			}

			const dialogData = this.getDialog(dialogId);
			const type = dialogData?.inputActions?.find((item) => item.userId === userId)?.action?.type;

			if (!type)
			{
				return;
			}

			InputActionListener.getInstance().checkAndStopInputAction({ dialogId, userId, type });
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<void>}
		 */
		async #processMessage(params)
		{
			const dialog = this.getDialog(params.dialogId);
			const hasUnloadMessages = dialog.hasNextPage;
			if (hasUnloadMessages)
			{
				await this.#storeMessage(params);

				return;
			}

			await this.#setMessage(params);
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<void>}
		 */
		async #storeMessage(params)
		{
			this.logger.info('#storeMessage params:', params);

			const message = MessageDataConverter.fromPullToMessage(params);

			/**
			 * @type {MessagePullHandlerAdditionalEntities}
			 */
			const { additionalEntities } = params.message;
			await this.#processAdditionalEntities(additionalEntities);

			try
			{
				await this.store.dispatch('messagesModel/storeToLocalDatabase', [message]);
			}
			catch (error)
			{
				this.logger.error('#storeMessage.messagesModel/store.catch:', error);
			}
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<void>}
		 */
		async #setMessage(params)
		{
			const messageManager = this.getNewMessageManager(params);
			if (
				messageManager.isCommentChat()
				&& !this.store.getters['applicationModel/isDialogOpen'](params.dialogId))
			{
				return;
			}

			const message = MessageDataConverter.fromPullToMessage(params);

			/**
			 * @type {MessagePullHandlerAdditionalEntities}
			 */
			const { additionalEntities, templateId, id } = params.message;

			await this.#processAdditionalEntities(additionalEntities);

			const messageWithTemplateId = this.store.getters['messagesModel/isInChatCollection']({
				messageId: templateId,
			});

			const messageWithRealId = this.store.getters['messagesModel/isInChatCollection']({
				messageId: id,
			});

			if (messageWithRealId)
			{
				this.logger.warn(
					'New message pull handler: we already have this message',
					params.message,
				);

				try
				{
					await this.store.dispatch('messagesModel/update', {
						id,
						fields: this.withKnownForwardTitle(id, params.message),
					});
				}
				catch (error)
				{
					this.logger.error(
						'#setMessage.messagesModel/update.catch:',
						error,
					);
				}
			}
			else if (!messageWithRealId && messageWithTemplateId)
			{
				this.logger.warn(
					'New message pull handler: we already have the TEMPORARY message',
					params.message,
				);

				try
				{
					await this.store.dispatch('messagesModel/updateWithId', {
						id: templateId,
						fields: this.withKnownForwardTitle(templateId, params.message),
					});
				}
				catch (error)
				{
					this.logger.error(
						'#setMessage.messagesModel/updateWithId.catch:',
						error,
					);
				}
			}
			// it's an opponent message or our own message from somewhere else
			else if (!messageWithRealId && !messageWithTemplateId)
			{
				this.logger.warn(
					'New message pull handler: we dont have this message',
					params.message,
				);

				const prevMessageId = this.store.getters['messagesModel/getLastId'](message.chatId);
				try
				{
					await this.store.dispatch('messagesModel/add', message);

					/** @type {ScrollToBottomEvent} */
					const scrollToBottomEventData = {
						dialogId: message.dialogId,
						messageId: message.id,
						withAnimation: true,
						prevMessageId,
					};

					BX.postComponentEvent(EventType.dialog.external.scrollToBottom, [scrollToBottomEventData]);
				}
				catch (error)
				{
					this.logger.error(
						'#setMessage.messagesModel/add.catch:',
						error,
					);
				}
			}
		}

		/**
		 * @param {MessageAddParams} params
		 */
		async #setCommentInfo(params)
		{
			const messageManager = this.getNewMessageManager(params);
			if (
				messageManager.hostsDiscussions()
				&& messageManager.getMessage().senderId === MessengerParams.getUserId()
			) // use only handleMessageChat
			{
				const message = messageManager.getMessage();

				const commentInfo = this.store.getters['commentModel/getByMessageId'](message.id);
				if (Type.isNil(commentInfo))
				{
					return;
				}

				await this.store.dispatch('commentModel/subscribe', {
					messageId: message.id,
				});

				return;
			}

			if (!messageManager.isCommentChat())
			{
				return;
			}

			// The whole binding of the discussion to its parent post lives in the chat block:
			// without it there is nothing to attach the plate to, so nothing is written at all.
			const chat = params.chat?.[params.chatId];
			if (!chat)
			{
				// identifiers only: the payload of the event carries the text of the message, its
				// author and the list of users, and the error level is enabled by default
				this.logger.error('#setCommentInfo: no chat data for chatId', {
					chatId: params.chatId,
					dialogId: params.dialogId,
					chatKeys: Object.keys(params.chat ?? {}),
				});

				return;
			}

			const parentChatId = chat.parent_chat_id;

			await this.store.dispatch('commentModel/setComment', {
				messageId: chat.parent_message_id,
				chatId: params.chatId,
				messageCount: chat.message_count,
				// the aggregate of the replies themselves: message_count stays beside it and keeps
				// counting the replies already deleted, so the plate must not be built from it
				replyCount: chat.replyCount,
				dialogId: params.dialogId,
				newUserId: params.message.senderId,
			});

			const dialog = this.store.getters['dialoguesModel/getByChatId'](parentChatId);
			if (!dialog)
			{
				return;
			}

			const recentItem = this.getRecent(dialog.dialogId);
			if (!recentItem)
			{
				return;
			}

			await this.store.dispatch('recentModel/update', [{
				id: dialog.dialogId,
			}]);
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<any>}
		 */
		async #updateCopilot(params)
		{
			const copilot = params.copilot;
			if (!Type.isArrayFilled(copilot?.messages))
			{
				return;
			}

			const copilotModel = {
				dialogId: params.dialogId,
				chats: copilot.chats,
				aiProvider: '',
				roles: copilot.roles,
				messages: copilot.messages,
			};

			try
			{
				await this.store.dispatch('dialoguesModel/copilotModel/setCollection', copilotModel);
			}
			catch (error)
			{
				this.logger.error('#updateCopilot:', error);
			}
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {Promise<void>}
		 */
		async updateOpenline(params)
		{
			const messageManager = this.getNewMessageManager(params);
			if (!messageManager.isOpenLineChat())
			{
				return;
			}

			// The legacy WebView chat keeps the session as the server sends it.
			const isNativeDialog = Feature.isOpenlinesNativeDialogAvailable;
			if (isNativeDialog && Type.isBoolean(params.lines?.pinned))
			{
				// The service registers itself when its extension is loaded, so it may be absent here.
				serviceLocator.get('openline-service')?.markServerConfirmed(Number(params.chatId), ['pinned']);
			}

			try
			{
				const session = this.#prepareOpenlineModel(params);
				if (isNativeDialog)
				{
					const local = this.store.getters['dialoguesModel/openlinesModel/getSession'](Number(params.chatId));
					const incoming = {
						...session,
						isClosedForOperator: OpenlineHelper.isNumericStatusClosedForOperator(params.lines.status),
					};
					session.isClosed = OpenlineHelper.resolveSessionClosed(incoming, local).isClosed;
				}

				await this.store.dispatch('dialoguesModel/openlinesModel/set', [session]);
			}
			catch (error)
			{
				this.logger.error('updateOpenline:', error);
			}
		}

		/**
		 * @param {MessageAddParams} params
		 * @return {OpenlinesSessionModelState}
		 */
		#prepareOpenlineModel(params)
		{
			const openline = params.lines;

			return {
				id: openline.id,
				operatorId: openline.operatorId,
				chatId: params.chatId,
				status: openline.statusGroup,
				queueId: openline.queueId,
				pinned: openline.pinned,
				isClosed: openline.isClosed,
			};
		}

		/**
		 * @param {MessagePullHandlerUpdateParams} updateParams
		 */
		async #updateMessage(updateParams)
		{
			const { params, text, id, block = {} } = updateParams;

			const message = this.getMessage(id);
			if (!message)
			{
				return;
			}

			if (message.params && message.params.replyId)
			{
				// this copyrighting params needs for update quote – not deleting
				// since version 24 on module im, the replyId comes from server
				params.replyId = message.params.replyId;
			}

			await this.store.dispatch('messagesModel/update', {
				id,
				fields: {
					text,
					params,
					block,
				},
				// the event carries the text of the server in full, so an empty one is a removed text of any
				// message and not a partial update; a text absent altogether is still dropped by the validator
				allowEmptyText: true,
			});
		}

		/**
		 * A file dropped from the composition stays in the model and in the local database on its own:
		 * the delete router of FileWriter is empty, so the repository is asked for the cleanup and the
		 * model drops only what the local database no longer keeps for any other message.
		 *
		 * @param {MessagePullHandlerUpdateParams} params
		 * @param {Array<number|string>} previousFileIdList
		 */
		async #deleteDroppedFiles(params, previousFileIdList)
		{
			// no row of such a chat reaches the local database, so the reference check would report the
			// file unused for lack of data and drop the entity of a file another message still shows
			if (!DialogHelper.createByChatId(params.chatId)?.isLocalStorageSupported)
			{
				return;
			}

			const droppedIdList = this.#getDroppedFileIdList(previousFileIdList, params.params?.FILE_ID);
			if (!Type.isArrayFilled(droppedIdList))
			{
				return;
			}

			// two updates of one message interleave here: the row of the local database is written by a
			// writer of its own and lags behind, which is why the reference check skips the row of this
			// very message - and with it the composition a newer update has already brought back. The
			// model is written synchronously, so what it holds right now is what tells the two apart
			const restoredIdSet = this.#getCompositionOfTheModel(params.id);
			const idListToCleanUp = droppedIdList.filter((fileId) => !restoredIdSet.has(fileId));
			if (!Type.isArrayFilled(idListToCleanUp))
			{
				return;
			}

			const deletedIdList = await serviceLocator.get('core').getRepository().file
				.deleteUnusedByIdList(idListToCleanUp, params.id)
			;

			await Promise.all(
				deletedIdList.map((fileId) => this.store.dispatch('filesModel/delete', { id: fileId })),
			);
		}

		/**
		 * An update without a composition is not an empty composition: the whole list has to be known
		 * to tell what was dropped from it.
		 *
		 * @param {Array<number|string>} previousFileIdList
		 * @param {Array<number|string>} [currentFileIdList]
		 * @return {Array<number>}
		 */
		#getDroppedFileIdList(previousFileIdList, currentFileIdList)
		{
			if (!Type.isArrayFilled(previousFileIdList) || !Type.isArray(currentFileIdList))
			{
				return [];
			}

			const currentIdSet = new Set(currentFileIdList.map((fileId) => Number.parseInt(fileId, 10)));

			return previousFileIdList
				.map((fileId) => Number.parseInt(fileId, 10))
				.filter((fileId) => !Number.isNaN(fileId) && !currentIdSet.has(fileId))
			;
		}

		/**
		 * Composition the model holds at this very moment. The model keeps the identifiers of the files
		 * as they came - the update by pull writes strings, the local database gives numbers back - so
		 * the set is built of numbers, as the list of the dropped ones is.
		 *
		 * @param {MessageId} messageId
		 * @return {Set<number>}
		 */
		#getCompositionOfTheModel(messageId)
		{
			const fileIdList = this.getMessage(messageId)?.files ?? [];

			return new Set(
				fileIdList
					.map((fileId) => Number.parseInt(fileId, 10))
					.filter((fileId) => !Number.isNaN(fileId)),
			);
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {AddReactionParams} params
		 */
		async #updateAnchor(dialogId, params)
		{
			const chatId = DialogHelper.isDialogId(dialogId) ? Number(dialogId.slice(4)) : dialogId;
			const { userId, actualReactions, reaction } = params;
			const anchors = this.store.getters['anchorModel/getByMessageId'](
				chatId,
				actualReactions.reaction.messageId,
			);

			if (!Type.isArrayFilled(anchors))
			{
				return;
			}

			let userAnchor = null;
			for (let i = anchors.length - 1; i >= 0; i--)
			{
				if (anchors[i].fromUserId === userId && anchors[i].messageId === actualReactions.reaction.messageId)
				{
					userAnchor = anchors[i];
					break;
				}
			}

			if (userAnchor)
			{
				userAnchor.subType = reaction;

				await this.store.dispatch('anchorModel/updateByAuthorId', userAnchor);
			}
		}

		/**
		 * @param {number} messageId
		 * @param {ReactionType} reaction
		 * @param {number} userId
		 * @return {Record<ReactionType, Array<number>>}
		 */
		#addUserIdToReactionsUserCollection(messageId, reaction, userId)
		{
			const currentReaction = this.store.getters['messagesModel/reactionsModel/getByMessageId'](messageId);

			let currentReactionUsersByKey = [];
			if (currentReaction && Type.isMap(currentReaction.reactionUsers))
			{
				currentReactionUsersByKey = currentReaction.reactionUsers.get(reaction) || [];
			}

			const newReactionUsersByKey = currentReactionUsersByKey.includes(userId)
				? currentReactionUsersByKey
				: [...currentReactionUsersByKey, userId];

			const newReactionUsers = currentReaction && Type.isMap(currentReaction.reactionUsers)
				? new Map(currentReaction.reactionUsers)
				: new Map();
			newReactionUsers.set(reaction, newReactionUsersByKey);

			return newReactionUsers;
		}

		/**
		 * @param {number} messageId
		 * @param {ReactionType} reaction
		 * @param {number} userId
		 * @return {Record<ReactionType, Array<number>>}
		 */
		#removeUserIdFromReactionsUserCollection(messageId, reaction, userId)
		{
			const currentReaction = this.store.getters['messagesModel/reactionsModel/getByMessageId'](messageId);
			const currentReactionUsersByKey = currentReaction?.reactionUsers.get(reaction) || [];

			const newReactionUsersByKey = currentReactionUsersByKey.filter(
				(removingUserId) => Number(removingUserId) !== Number(userId),
			);

			const newReactionUsers = new Map(currentReaction.reactionUsers);
			newReactionUsers.set(reaction, newReactionUsersByKey);

			if (newReactionUsersByKey.length === 0)
			{
				newReactionUsers.delete(reaction);
			}
			else
			{
				newReactionUsers.set(reaction, newReactionUsersByKey);
			}

			return newReactionUsers;
		}

		/**
		 * @param {PullExtraParams} extra
		 * @param {AddReactionParams|DeleteReactionParams} params
		 * @returns {boolean}
		 */
		#shouldSkipReactionByUuidAndCounters(extra, params)
		{
			if (!UuidManager.getInstance().hasActionUuid(extra.action_uuid))
			{
				return false;
			}

			const {
				actualReactions: { reaction: actualReactionsState },
				reaction,
			} = params;

			const currentReactionState = this.store.getters['messagesModel/reactionsModel/getByMessageId'](actualReactionsState.messageId);

			const countersEqual = this.#areReactionCountersEqual(currentReactionState, actualReactionsState, reaction);

			this.logger.log('handleReaction: comparing counters', {
				reaction,
				currentCounter: currentReactionState?.reactionCounters?.[reaction],
				pullCounter: actualReactionsState?.reactionCounters?.[reaction],
			});

			UuidManager.getInstance().removeActionUuid(extra.action_uuid);

			if (countersEqual)
			{
				this.logger.log('handleReaction: we already locally processed this action and counters are equal');

				return true;
			}
			this.logger.log('handleReaction: counters are different, continue processing');

			return false;
		}

		/**
		 * @param {object} currentReactionState
		 * @param {object} actualReactionsState
		 * @param {string} reaction
		 * @returns {boolean}
		 */
		#areReactionCountersEqual(currentReactionState, actualReactionsState, reaction)
		{
			let currentCounter = 0;
			let pullCounter = 0;

			if (Type.isNumber(currentReactionState?.reactionCounters?.[reaction]))
			{
				currentCounter = currentReactionState.reactionCounters[reaction];
			}

			if (Type.isNumber(actualReactionsState?.reactionCounters?.[reaction]))
			{
				pullCounter = actualReactionsState.reactionCounters[reaction];
			}

			return currentCounter === pullCounter;
		}

		/**
		 * @param {RawMessage} message
		 */
		async #checkMessageParams(message)
		{
			if (Type.isArray(message.params) && message.params.length === 0)
			{
				return;
			}

			// The param is set only in auto-task info messages (TaskService::fillParams), so its presence
			// is a sufficient trigger. The message is no longer system: since 2026-05 the backend sends it
			// on behalf of the source message author, so checking message.system === 'Y' would never match.
			const autoTaskTriggerMessageId = Number(message.params.AI_TASK_TRIGGER_MESSAGE_ID);
			if (
				Type.isNumber(autoTaskTriggerMessageId)
				&& !Number.isNaN(autoTaskTriggerMessageId)
			)
			{
				this.logger.log('#checkMessageParams: this message is trigger ai task final');

				// The card ends the whole operation, not the anchor alone: in multiselect a per-message wipe
				// would leave the rest of the set lit with nothing to take it down, and the set is known to
				// the manager only. The card does not always arrive, so this is a shortcut of the terminal
				// frame timeout of the manager, never a replacement for it.
				const aiTaskIndicationManager = this.#getAiTaskIndicationManager(
					message.chatId,
					autoTaskTriggerMessageId,
				);
				if (aiTaskIndicationManager?.isActive(autoTaskTriggerMessageId))
				{
					// The manager writes the switch-off frame itself and wipes the subfields a moment later, so
					// the legacy clear below must not run over it: committed in the same tick it would be the
					// state the redraw reads, and the native side would never receive the frame that stops the
					// animation. The clear stays for the old track, where nothing else takes the state down.
					aiTaskIndicationManager.finish();

					return;
				}

				const payloadParams = {
					id: autoTaskTriggerMessageId,
					fields: {
						visualState: { aiTaskStatus: null },
					},
				};

				await this.store.dispatch('messagesModel/updateVisualState', payloadParams);
			}
		}
	}

	module.exports = { MessagePullHandler };
});
