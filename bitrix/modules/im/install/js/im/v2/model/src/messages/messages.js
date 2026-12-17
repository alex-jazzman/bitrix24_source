import { Runtime, Type, type JsonObject } from 'main.core';
import { BuilderModel, type GetterTree, type ActionTree, type MutationTree } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import {
	CopilotSimpleReasoningPlanField,
	DeliveryTimeout,
	MessageComponent,
	MessageType,
	UserIdNetworkPrefix,
	type AttachConfig,
} from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { prepareRecentGenerationState, mergeRecentGenerationState } from 'im.v2.lib.copilot-simple-status';
import { UserManager } from 'im.v2.lib.user';
import { Utils } from 'im.v2.lib.utils';
import { formatFieldsWithConfig, type ImModelMessage, type ImModelFile } from 'im.v2.model';
import { MessageManager } from 'im.v2.lib.message';

import { type RawMessage } from '../type/message';
import { convertToNumber } from '../utils/format';
import {
	isHistoryBorderKnown,
	isMessageAboveHistoryBorder,
	isMessageBehindHistoryBorder,
	revertHistoryBorder,
} from '../utils/history-border';
import { messageFieldsConfig } from './format/field-config';
import { AnchorsModel } from './nested-modules/anchors/anchors';
import { CommentsModel } from './nested-modules/comments/comments';
import { MessageBuilderModel } from './nested-modules/builder/builder';
import { PinModel } from './nested-modules/pin';
import { ReactionsModel } from './nested-modules/reactions';
import { SelectModel } from './nested-modules/select';

type MessageId = string | number;

type RecentGenerationSnapshot = {
	message: RawMessage,
	block?: JsonObject,
	source: 'rest' | 'messageUpdate' | 'params' | 'block',
	loadToken?: Object,
	addToChatCollection?: boolean,
};

type PreviewLoadState = {
	blockPresence: 'unknown' | 'absent' | 'present',
	blocksComplete: boolean,
};

type PreviewEvidence = {
	blockPresence?: 'absent' | 'present',
	invalidateFullSnapshot: boolean,
};

type PreviewStateContext = {
	currentState: ?JsonObject,
	incomingState: ?JsonObject,
	generationState: ?JsonObject,
	suppliedState?: JsonObject,
};

type MessagesState = {
	deletedRecentGenerationIds: Set<MessageId>,
	builder: {
		blockPresence: Map<string, 'unknown' | 'absent' | 'present'>,
		fullSnapshotIds: Set<string>,
		builderCollection: Map<MessageId, JsonObject>,
		blockCollection: Map<MessageId, JsonObject[]>,
	},
	collection: {
		[messageId: string]: ImModelMessage
	},
	chatCollection: {
		[chatId: string]: Set<string | number>
	},
	loadingMessages: {
		[previousSibling: MessageId]: ImModelMessage,
	},
	historyBorderCollection: {
		[chatId: string]: number
	},
};

export class MessagesModel extends BuilderModel
{
	#previewEvidence: WeakMap<ImModelMessage, PreviewEvidence> = new WeakMap();
	#recentGenerationLoadTokens: Map<Object, number> = new Map();
	#recentGenerationEvents: JsonObject[] = [];
	#recentGenerationPointerEvents: JsonObject[] = [];
	#recentGenerationSequence: number = 0;

	getName(): string
	{
		return 'messages';
	}

	getNestedModules(): { [moduleName: string]: BuilderModel }
	{
		return {
			pin: PinModel,
			reactions: ReactionsModel,
			comments: CommentsModel,
			select: SelectModel,
			anchors: AnchorsModel,
			builder: MessageBuilderModel,
		};
	}

	getState(): MessagesState
	{
		return {
			collection: {},
			chatCollection: {},
			loadingMessages: {},
			historyBorderCollection: {},
			deletedRecentGenerationIds: new Set(),
		};
	}

	getElementState(): ImModelMessage
	{
		return {
			id: 0,
			chatId: 0,
			authorId: 0,
			replyId: 0,
			date: new Date(),
			text: '',
			files: [],
			attach: [],
			keyboard: [],
			unread: false,
			viewed: true,
			viewedByOthers: false,
			sending: false,
			error: false,
			notDelivered: false,
			sendingTs: 0,
			componentId: MessageComponent.default,
			componentParams: {},
			forward: {
				id: '',
				userId: 0,
			},
			isEdited: false,
			isDeleted: false,
			canRegenerate: false,
			aiRequestTemplate: null,
			[CopilotSimpleReasoningPlanField]: null,
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getGetters(): GetterTree
	{
		return {
			/** @function messages/getByChatId */
			getByChatId: (state: MessagesState, getters) => (chatId: number) => {
				if (!state.chatCollection[chatId])
				{
					return [];
				}

				const fakeFirstMessage: { id: string } = { id: this.#makeFakePreviousSiblingId(chatId) };
				const firstLoadingMessages: Array<ImModelMessage> = this.#findNextLoadingMessages(
					fakeFirstMessage,
					getters,
				);

				return [...state.chatCollection[chatId]]
					.map((messageId: number | string) => {
						return state.collection[messageId];
					})
					.sort(this.#sortCollection)
					.reduce((acc: Array<ImModelMessage>, message: ImModelMessage) => {
						acc.push(message, ...this.#findNextLoadingMessages(message, getters));

						return acc;
					}, [...firstLoadingMessages]);
			},
			/** @function messages/getById */
			getById: (state: MessagesState) => (id: number | string): ?ImModelMessage => {
				return state.collection[id];
			},
			/** @function messages/getByIdList */
			getByIdList: (state: MessagesState) => (idList: number[]): ImModelMessage[] => {
				const result = [];
				idList.forEach((id) => {
					if (state.collection[id])
					{
						result.push(state.collection[id]);
					}
				});

				return result;
			},
			/** @function messages/hasMessage */
			hasMessage: (state: MessagesState) => ({ chatId, messageId }) => {
				if (!state.chatCollection[chatId])
				{
					return false;
				}

				return state.chatCollection[chatId].has(messageId);
			},
			/** @function messages/isForward */
			isForward: (state: MessagesState) => (id: number | string) => {
				const message = state.collection[id];
				if (!message)
				{
					return false;
				}

				return Type.isStringFilled(message.forward.id);
			},
			/** @function messages/isVideoNote */
			isVideoNote: (state: MessagesState, getters: GetterTree) => (id: number | string) => {
				const message = state.collection[id];
				if (!message)
				{
					return false;
				}

				return getters.getMessageFiles(id).some((file: ImModelFile) => file.isVideoNote);
			},
			/** @function messages/isExists */
			isExists: (state: MessagesState) => (id: number | string) => {
				const message = state.collection[id];

				return message && !message.isDeleted;
			},
			/** @function messages/isInChatCollection */
			isInChatCollection: (state: MessagesState) => (payload: {messageId: number}): boolean => {
				const { messageId } = payload;
				const message = state.collection[messageId];
				if (!message)
				{
					return false;
				}
				const { chatId } = message;

				return state.chatCollection[chatId]?.has(messageId);
			},
			/** @function messages/getFirstId */
			getFirstId: (state: MessagesState) => (chatId: number): number => {
				if (!state.chatCollection[chatId])
				{
					return 0;
				}

				return this.#findLowestMessageId(state, chatId);
			},
			/** @function messages/getLastId */
			getLastId: (state: MessagesState) => (chatId: number): number => {
				if (!state.chatCollection[chatId])
				{
					return 0;
				}

				return this.#findMaxMessageId(state, chatId);
			},
			/** @function messages/getHistoryBorder */
			getHistoryBorder: (state: MessagesState) => (chatId: number): number => {
				return state.historyBorderCollection[chatId] ?? 0;
			},
			/** @function messages/isBehindHistoryBorder */
			isBehindHistoryBorder: (state: MessagesState) => (chatId: number, messageId: MessageId): boolean => {
				return isMessageBehindHistoryBorder(messageId, state.historyBorderCollection[chatId]);
			},
			/** @function messages/getLastOwnMessageId */
			getLastOwnMessageId: (state: MessagesState) => (chatId: number): number => {
				if (!state.chatCollection[chatId])
				{
					return 0;
				}

				return this.#findLastOwnMessageId(state, chatId);
			},
			/** @function messages/getLastForeignMessageId */
			getLastForeignMessageId: (state: MessagesState) => (chatId: number): number => {
				if (!state.chatCollection[chatId])
				{
					return 0;
				}

				return this.#findLastForeignMessageId(state, chatId);
			},
			/** @function messages/getLastOwnMessage */
			getLastOwnMessage: (state: MessagesState, getters: GetterTree) => (chatId: number): ?ImModelMessage => {
				if (!state.chatCollection[chatId])
				{
					return null;
				}

				const lastOwnMessage = this.#findLastOwnMessage(getters.getByChatId(chatId));

				return state.collection[lastOwnMessage?.id] ?? lastOwnMessage;
			},
			/** @function messages/getFirstUnread */
			getFirstUnread: (state: MessagesState) => (chatId: number): number => {
				if (!state.chatCollection[chatId])
				{
					return 0;
				}

				return this.#findFirstUnread(state, chatId);
			},
			/** @function messages/getChatUnreadMessages */
			getChatUnreadMessages: (state: MessagesState) => (chatId: number): ImModelMessage[] => {
				if (!state.chatCollection[chatId])
				{
					return [];
				}

				const messages = [...state.chatCollection[chatId]].map((messageId: number | string) => {
					return state.collection[messageId];
				});

				return messages.filter((message: ImModelMessage) => {
					return message.unread === true;
				});
			},
			/** @function messages/getMessageFiles */
			getMessageFiles: (state: MessagesState) => (payload: number): ImModelFile[] => {
				const messageId = payload;
				if (!state.collection[messageId])
				{
					return [];
				}

				// The composition can run ahead of the entities: an edit writes the saved file ids into
				// the model at once, while the files themselves arrive with the pull event. Consumers
				// read this as a list of files, so an id with nothing behind it is dropped, not passed
				// on as a hole.
				return state.collection[messageId].files
					.map((fileId) => this.store.getters['files/get'](fileId, true))
					.filter(Boolean);
			},
			/** @function messages/getMessageType */
			getMessageType: (state: MessagesState) => (messageId: number): ?$Values<typeof MessageType> => {
				const message = state.collection[messageId];
				if (!message)
				{
					return null;
				}

				const currentUserId = Core.getUserId();
				if (message.authorId === 0)
				{
					return MessageType.system;
				}

				if (message.authorId === currentUserId)
				{
					return MessageType.self;
				}

				return MessageType.opponent;
			},
			/** @function messages/getPreviousMessage */
			getPreviousMessage: (state: MessagesState) => (payload: {messageId: number, chatId: number}): ?ImModelMessage => {
				const { messageId, chatId } = payload;
				const message = state.collection[messageId];
				if (!message)
				{
					return null;
				}

				const chatCollection = [...state.chatCollection[chatId]];
				const initialMessageIndex = chatCollection.indexOf(messageId);
				const desiredMessageId = chatCollection[initialMessageIndex - 1];
				if (!desiredMessageId)
				{
					return null;
				}

				return state.collection[desiredMessageId];
			},
			/** @function messages/findPreviousMessageId */
			findPreviousMessageId: (state, getters) => (payload: { messageId: MessageId, chatId: number }): MessageId => {
				const chatCollection: Array<ImModelMessage> = getters.getByChatId(payload.chatId);
				const currentMessageIndex: number = chatCollection.findIndex((message: ImModelMessage) => {
					return message.id === payload.messageId;
				});

				if (currentMessageIndex > 0)
				{
					return chatCollection[currentMessageIndex - 1].id;
				}

				// Nothing precedes the message: anchor to the same fake id getByChatId starts the loading
				// chain from, otherwise a re-anchored loading message stays in the store but leaves the feed
				return this.#makeFakePreviousSiblingId(payload.chatId);
			},
			/** @function messages/findLastChatMessageId */
			findLastChatMessageId: (state, getters) => (chatId: number): MessageId | null => {
				const lastMessage: ?ImModelMessage = getters.getByChatId(chatId).pop();
				if (lastMessage)
				{
					return lastMessage.id;
				}

				return null;
			},
			/** @function messages/hasLoadingMessageByPreviousSiblingId */
			hasLoadingMessageByPreviousSiblingId: (state: MessagesState) => (messageId: MessageId): boolean => {
				return Boolean(state.loadingMessages[messageId]);
			},
			/** @function messages/getLoadingMessageByPreviousSiblingId */
			getLoadingMessageByPreviousSiblingId: (state: MessagesState) => (messageId: MessageId): ?ImModelMessage => {
				return state.loadingMessages[messageId] ?? null;
			},
			/** @function messages/getLoadingMessageByMessageId */
			getLoadingMessageByMessageId: (state: MessagesState) => (messageId: MessageId): ?ImModelMessage => {
				const message: ImModelMessage = Object
					.values(state.loadingMessages)
					.find((currentMessage: ImModelMessage) => {
						return currentMessage.id === messageId;
					});

				if (message)
				{
					return message;
				}

				return null;
			},
			/** @function messages/hasLoadingMessageByMessageId */
			hasLoadingMessageByMessageId: (state: MessagesState, getters) => (messageId: MessageId): boolean => {
				return getters.getLoadingMessageByMessageId(messageId) !== null;
			},
			/** @function messages/getPreviewLoadState */
			getPreviewLoadState: (
				state: MessagesState,
				getters,
				rootState,
				rootGetters,
			) => (id: MessageId): PreviewLoadState => {
				return {
					blockPresence: state.builder.blockPresence.get(String(id)) ?? 'unknown',
					blocksComplete: rootGetters['messages/builder/hasFullSnapshot'](id),
				};
			},
			/** @function messages/isRecentGenerationDeleted */
			isRecentGenerationDeleted: (state: MessagesState) => (id: MessageId): boolean => {
				return state.deletedRecentGenerationIds.has(id);
			},
			/** @function messages/getRecentGenerationPointerEvents */
			getRecentGenerationPointerEvents: () => (token: Object): JsonObject[] => {
				const sequence = this.#recentGenerationLoadTokens.get(token);
				if (Type.isUndefined(sequence))
				{
					return [];
				}

				return Runtime.clone(this.#recentGenerationPointerEvents.filter((event) => event.sequence > sequence));
			},
			/** @function messages/canApplyRecentGenerationBlock */
			canApplyRecentGenerationBlock: (state: MessagesState) => (id: MessageId): boolean => {
				const generationState = prepareRecentGenerationState(
					state.collection[id]?.componentParams?.aiAssistantRecentState,
				);

				return !state.deletedRecentGenerationIds.has(id) && (!generationState || generationState.phase === 'active');
			},
			/** @function messages/isRealMessage */
			isRealMessage: () => (messageId: MessageId): boolean => {
				return !MessageManager.isTempMessage(messageId);
			},
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getActions(): ActionTree
	{
		return {
			/** @function messages/beginRecentGenerationLoad */
			beginRecentGenerationLoad: () => {
				const token = Object.freeze({});
				this.#recentGenerationLoadTokens.set(token, this.#recentGenerationSequence);

				return token;
			},
			/** @function messages/endRecentGenerationLoad */
			endRecentGenerationLoad: (store, token: Object) => {
				this.#recentGenerationLoadTokens.delete(token);
				const oldestSequence = Math.min(...this.#recentGenerationLoadTokens.values());
				this.#recentGenerationEvents = this.#recentGenerationEvents.filter((event) => {
					return event.sequence > oldestSequence;
				});
				this.#recentGenerationPointerEvents = this.#recentGenerationPointerEvents.filter((event) => {
					return event.sequence > oldestSequence;
				});
			},
			/** @function messages/recordRecentGenerationPointerEvent */
			recordRecentGenerationPointerEvent: (store, event: JsonObject) => {
				if (this.#recentGenerationLoadTokens.size > 0)
				{
					this.#recentGenerationSequence += 1;
					this.#recentGenerationPointerEvents.push(Runtime.clone({
						...event,
						sequence: this.#recentGenerationSequence,
					}));
				}
			},
			/** @function messages/recordRecentGenerationEvent */
			recordRecentGenerationEvent: (store, event: JsonObject) => {
				const message = store.state.collection[event.id];
				const isPendingUnknownDelta = !message && this.#recentGenerationLoadTokens.size > 0
					&& ['append', 'update', 'delete'].includes(event.operation)
					&& !store.state.deletedRecentGenerationIds.has(event.id);
				if (this.#isRecentGenerationMessage(message) || isPendingUnknownDelta)
				{
					const confirmsBlock = event.operation === 'set' || event.operation === 'append'
						|| store.state.builder.blockCollection.has(event.id);
					this.#recordRecentGenerationEvent({
						...event,
						previewEvidence: { blockPresence: confirmsBlock ? 'present' : undefined, invalidateFullSnapshot: false },
					});
				}
			},
			/** @function messages/applyRecentGenerationSnapshot */
			applyRecentGenerationSnapshot: (store, payload: RecentGenerationSnapshot) => {
				const { message, block, source, loadToken, addToChatCollection = true } = payload;
				const existingMessage = store.state.collection[message.id];
				if (store.state.deletedRecentGenerationIds.has(message.id)
					|| (existingMessage?.isDeleted && this.#isRecentGenerationMessage(existingMessage)))
				{
					return;
				}

				let preparedMessage = this.#prepareMessage(store, message, undefined, source !== 'params');
				if (this.#keepAboveHistoryBorder(store, [preparedMessage]).length === 0)
				{
					return;
				}

				const current = prepareRecentGenerationState(
					store.state.collection[message.id]?.componentParams?.aiAssistantRecentState,
				);
				const incoming = prepareRecentGenerationState(preparedMessage.componentParams?.aiAssistantRecentState);
				const rawState = this.#formatFields(message).componentParams?.aiAssistantRecentState;
				const suppliedState = prepareRecentGenerationState(rawState);
				const stateMatches = !current || (suppliedState
					&& incoming.revision === suppliedState.revision && incoming.phase === suppliedState.phase);
				const fullSnapshot = source === 'rest' || source === 'messageUpdate';
				const standaloneBlock = source === 'block' && (!current || current.phase === 'active')
					&& (Type.isUndefined(rawState) || stateMatches);
				const applyBlock = Type.isPlainObject(block) && ((fullSnapshot && stateMatches) || standaloneBlock);
				let preparedBuilder = applyBlock ? MessageBuilderModel.prepareSnapshot(block) : null;
				if (preparedBuilder)
				{
					this.#previewEvidence.set(preparedMessage, {
						...this.#previewEvidence.get(preparedMessage),
						blockPresence: 'present',
					});
				}

				if (source === 'rest' && this.#recentGenerationLoadTokens.has(loadToken))
				{
					const replayed = this.#replayRecentGenerationEvents(store, preparedMessage, preparedBuilder, loadToken);
					preparedMessage = replayed.message;
					preparedBuilder = replayed.builder;
				}
				else if (source !== 'rest')
				{
					this.#recordRecentGenerationMessage(store, message, preparedMessage, preparedBuilder);
				}

				store.commit('applyRecentGenerationSnapshot', {
					message: preparedMessage, builder: preparedBuilder, addToChatCollection,
				});
			},
			/** @function messages/setChatCollection */
			setChatCollection: (store, payload: {
				messages: RawMessage | RawMessage[],
				clearCollection: boolean,
				preservePreviewEvidence?: boolean,
				previewEvidenceMessageIds?: number[],
			}) => {
				const { preservePreviewEvidence = false, previewEvidenceMessageIds = [] } = payload;
				let { messages, clearCollection } = payload;
				clearCollection = clearCollection ?? false;
				if (!Array.isArray(messages) && Type.isPlainObject(messages))
				{
					messages = [messages];
				}

				messages = messages.map((message: RawMessage) => {
					const prepared = this.#prepareMessage(store, message);
					this.#recordRecentGenerationMessage(store, message, prepared);

					return prepared;
				});
				const chatId = messages[0]?.chatId;
				if (chatId && clearCollection)
				{
					const previewEvidenceMessages = preservePreviewEvidence
						? previewEvidenceMessageIds.map((id) => store.state.collection[id]).filter(Boolean) : [];
					const preserveMessageIds = preservePreviewEvidence
						? this.#keepAboveHistoryBorder(store, [...messages, ...previewEvidenceMessages])
							.map((message) => String(message.id)) : [];
					store.commit('clearCollection', { chatId, preserveMessageIds });
				}

				messages = this.#keepAboveHistoryBorder(store, messages);

				store.commit('store', { messages });
				store.commit('setChatCollection', { messages });
				this.store.dispatch('copilot/chats/checkMessagesForAiContent', { messages });
			},
			/** @function messages/store */
			store: (store, payload: RawMessage | RawMessage[]) => {
				let preparedMessages = payload;
				if (Type.isPlainObject(payload))
				{
					preparedMessages = [payload];
				}

				preparedMessages = preparedMessages.map((message: RawMessage) => {
					const prepared = this.#prepareMessage(store, message);
					this.#recordRecentGenerationMessage(store, message, prepared);

					return prepared;
				});
				preparedMessages = this.#keepAboveHistoryBorder(store, preparedMessages);

				if (preparedMessages.length === 0)
				{
					return;
				}

				store.commit('store', {
					messages: preparedMessages,
				});
				this.store.dispatch('copilot/chats/checkMessagesForAiContent', { messages: preparedMessages });
			},
			/** @function messages/add */
			add: (store, payload: RawMessage) => {
				const message = store.state.deletedRecentGenerationIds.has(payload.id)
					? null
					: this.#prepareMessage(store, payload)
				;
				if (message)
				{
					this.#recordRecentGenerationMessage(store, payload, message);
					store.commit('store', { messages: [message] });
					store.commit('setChatCollection', { messages: [message] });
					this.store.dispatch('copilot/chats/checkMessagesForAiContent', { messages: [message] });
				}

				return message?.id;
			},
			/** @function messages/updateWithId */
			updateWithId: (store, payload: {id: string | number, fields: Object}) => {
				const { id, fields } = payload;
				const currentMessage: ImModelMessage = store.state.collection[id];
				if (!currentMessage)
				{
					return;
				}

				// The server accepted the send before a cleanup and answers after it: the id it names
				// is behind the border, and the message being sent leaves the way the cleanup would have
				// taken it, instead of coming back as a message the server no longer shows.
				if (store.getters.isBehindHistoryBorder(currentMessage.chatId, fields.id))
				{
					void store.dispatch('delete', { id });

					return;
				}

				store.commit('updateWithId', {
					id,
					fields: this.#prepareMessage(store, fields, currentMessage),
				});
			},
			/** @function messages/update */
			update: (store, payload: {id: string | number, fields: Object}) => {
				const { id, fields } = payload;
				const currentMessage = store.state.collection[id];
				if (!currentMessage)
				{
					return;
				}

				const prepared = this.#prepareMessage(store, { ...fields, id });
				this.#recordRecentGenerationMessage(store, { ...fields, id }, prepared);
				store.commit('update', { id, fields: prepared });
			},
			/** @function messages/readMessages */
			readMessages: (store, payload: {chatId: number, messageIds: number[], exact?: boolean}): number => {
				const { chatId, messageIds, exact = false } = payload;
				if (!store.state.chatCollection[chatId])
				{
					return 0;
				}

				const chatMessages = [...store.state.chatCollection[chatId]].map((messageId: number) => {
					return store.state.collection[messageId];
				});

				let messagesToReadCount = 0;
				// exact (Feed->IM exact read): clear unread for EXACTLY the given messages,
				// no sweep up to max(ID) — other unread (including human messages) stays untouched.
				// Without the flag — prior behavior (range up to max), graceful degradation for old backend.
				const exactIds = exact ? new Set(messageIds) : null;
				const maxMessageId = exact ? null : this.#getMaxMessageId(messageIds);
				const messageIdsToView = messageIds;
				const messageIdsToRead = [];
				chatMessages.forEach((chatMessage: ImModelMessage) => {
					if (!chatMessage.unread)
					{
						return;
					}

					const shouldRead = exact ? exactIds.has(chatMessage.id) : chatMessage.id <= maxMessageId;
					if (shouldRead)
					{
						messagesToReadCount++;
						messageIdsToRead.push(chatMessage.id);
					}
				});

				store.commit('readMessages', {
					messageIdsToRead,
					messageIdsToView,
				});

				return messagesToReadCount;
			},
			/** @function messages/setViewedByOthers */
			setViewedByOthers: (store, payload: {ids: number[]}): number => {
				const { ids } = payload;
				store.commit('setViewedByOthers', {
					ids,
				});
			},
			/** @function messages/delete */
			delete: (store, payload: {id: string | number}) => {
				const { id } = payload;
				if (!store.state.collection[id])
				{
					// the collection entry can already be renamed away by updateWithId while the loading
					// message is still there - it must not outlive its own deletion
					if (store.getters.hasLoadingMessageByMessageId(id))
					{
						store.commit('deleteLoadingMessageByMessageId', {
							messageId: id,
						});
					}

					return;
				}

				if (store.getters.hasLoadingMessageByPreviousSiblingId(id))
				{
					const currentMessage: ImModelMessage = store.state.collection[id];
					const newPreviousMessageId: MessageId = store.getters.findPreviousMessageId({
						messageId: currentMessage.id,
						chatId: currentMessage.chatId,
					});

					store.commit('updateLoadingMessagePreviousSiblingId', {
						oldId: currentMessage.id,
						newId: newPreviousMessageId,
					});
				}

				if (store.getters.hasLoadingMessageByMessageId(id))
				{
					store.commit('deleteLoadingMessageByMessageId', {
						messageId: id,
					});
				}

				store.commit('delete', { id });
			},
			/** @function messages/clearChatCollection */
			clearChatCollection: (store, payload: {chatId: number, lastId?: number}) => {
				const { chatId, lastId } = payload;
				// The border is remembered here and not in the mutation: leaving and deleting a chat empty
				// the same collection without the server removing anything, and a border taken from them
				// would filter out the messages of the next load.
				if (isHistoryBorderKnown(lastId))
				{
					store.commit('setHistoryBorder', { chatId, lastId });
				}

				store.commit('clearCollection', { chatId, lastId });
			},
			/** @function messages/revertHistoryBorder */
			revertHistoryBorder: (store, payload: {chatId: number, expectedLastId: number, lastId: ?number}) => {
				store.commit('revertHistoryBorder', payload);
			},
			/** @function messages/deleteAttach */
			deleteAttach: (store, payload: {messageId: number, attachId: string }) => {
				const { messageId, attachId } = payload;
				const message: ImModelMessage = store.state.collection[messageId];
				if (!message || !Type.isArray(message.attach))
				{
					return;
				}

				const attach = message.attach.filter((attachItem: AttachConfig) => {
					return attachId !== attachItem.id;
				});

				store.commit('update', {
					id: messageId,
					fields: { ...message, ...this.#formatFields({ attach }) },
				});
			},
			/** @function messages/addLoadingMessage */
			addLoadingMessage: (store, payload: { message: ImModelMessage }) => {
				const message = {
					...this.getElementState(),
					...this.#formatFields(payload.message),
				};

				store.commit('store', {
					messages: [message],
				});

				if (!store.state.chatCollection[message.chatId])
				{
					store.commit('initChatCollection', {
						chatId: message.chatId,
					});
				}

				const previousSiblingId: ?MessageId = (() => {
					const id: number | string | null = store.getters.findLastChatMessageId(message.chatId);
					if (Type.isNull(id))
					{
						return this.#makeFakePreviousSiblingId(message.chatId);
					}

					return id;
				})();

				store.commit('addLoadingMessage', {
					message,
					previousSiblingId,
				});
			},
			/** @function messages/deleteLoadingMessageByMessageId */
			deleteLoadingMessageByMessageId: (store, payload: { messageId: string }) => {
				store.commit('deleteLoadingMessageByMessageId', {
					...payload,
				});
			},
		};
	}

	/* eslint-disable no-param-reassign */
	// eslint-disable-next-line max-lines-per-function
	getMutations(): MutationTree
	{
		return {
			setChatCollection: (state: MessagesState, payload: {messages: ImModelMessage[]}) => {
				Logger.warn('Messages model: setChatCollection mutation', payload);
				payload.messages.forEach((message) => {
					if (!state.chatCollection[message.chatId])
					{
						state.chatCollection[message.chatId] = new Set();
					}
					state.chatCollection[message.chatId].add(message.id);
				});
			},
			initChatCollection: (state: MessagesState, payload: { chatId: number }) => {
				if (!state.chatCollection[payload.chatId])
				{
					state.chatCollection[payload.chatId] = new Set();
				}
			},
			applyRecentGenerationSnapshot: (state: MessagesState, payload) => {
				const { message, builder, addToChatCollection = true } = payload;
				this.#applyPreviewEvidence(state, message);
				state.collection[message.id] = message;
				if (addToChatCollection)
				{
					if (!state.chatCollection[message.chatId])
					{
						state.chatCollection[message.chatId] = new Set();
					}
					state.chatCollection[message.chatId].add(message.id);
				}

				if (builder)
				{
					state.builder.builderCollection.set(message.id, builder.params);
					state.builder.blockCollection.set(message.id, builder.blocks);
					if (builder.fullSnapshot)
					{
						state.builder.fullSnapshotIds.add(String(message.id));
					}
					else
					{
						state.builder.fullSnapshotIds.delete(String(message.id));
					}
				}
			},
			store: (state: MessagesState, payload: {messages: ImModelMessage[]}) => {
				Logger.warn('Messages model: store mutation', payload);
				payload.messages.forEach((message) => {
					this.#applyPreviewEvidence(state, message);
					state.collection[message.id] = message;
				});
			},
			updateWithId: (state: MessagesState, payload: {id: number | string, fields: Object}) => {
				Logger.warn('Messages model: updateWithId mutation', payload);
				const { id, fields } = payload;
				const currentMessage = { ...state.collection[id] };

				const oldKey = String(id);
				const newKey = String(fields.id);
				if (oldKey !== newKey && state.builder.blockPresence.has(oldKey))
				{
					state.builder.blockPresence.set(newKey, state.builder.blockPresence.get(oldKey));
					state.builder.blockPresence.delete(oldKey);
				}

				if (oldKey !== newKey && state.builder.fullSnapshotIds.delete(oldKey))
				{
					state.builder.fullSnapshotIds.add(newKey);
				}

				this.#applyPreviewEvidence(state, fields);
				delete state.collection[id];
				state.collection[fields.id] = { ...currentMessage, ...fields, sending: false };

				if (state.chatCollection[currentMessage.chatId].has(id))
				{
					state.chatCollection[currentMessage.chatId].delete(id);
					state.chatCollection[currentMessage.chatId].add(fields.id);
				}
			},
			update: (state: MessagesState, payload: {id: number | string, fields: Object}) => {
				Logger.warn('Messages model: update mutation', payload);
				const { id, fields } = payload;
				this.#applyPreviewEvidence(state, fields);
				Object.assign(state.collection[id], fields);
			},
			delete: (state: MessagesState, payload: {id: number | string}) => {
				Logger.warn('Messages model: delete mutation', payload);
				const { id } = payload;
				const message = state.collection[id];
				const { chatId } = message;
				state.builder.blockPresence.delete(String(id));
				state.builder.fullSnapshotIds.delete(String(id));
				if (this.#isRecentGenerationMessage(message))
				{
					state.deletedRecentGenerationIds.add(id);
					state.builder.builderCollection.delete(id);
					state.builder.blockCollection.delete(id);
				}
				state.chatCollection[chatId]?.delete(id);
				delete state.collection[id];
			},
			// lastId is the border of a history cleanup: the server hides the messages up to it and keeps
			// whatever arrived above, so those messages stay in the collection. Without a border every
			// server message goes.
			clearCollection: (state: MessagesState, payload: {
				chatId: number,
				lastId?: number,
				preserveMessageIds?: string[],
			}) => {
				Logger.warn('Messages model: clear collection mutation', payload.chatId);
				const { chatId, lastId } = payload;
				const preserveMessageIds = new Set(payload.preserveMessageIds ?? []);
				const currentCollection = state.chatCollection[chatId];
				if (!currentCollection)
				{
					state.chatCollection[chatId] = new Set();

					return;
				}

				const keptMessageIds = [...currentCollection].filter((messageId) => {
					return isMessageAboveHistoryBorder(messageId, lastId);
				});
				currentCollection.forEach((messageId) => {
					if (!isMessageAboveHistoryBorder(messageId, lastId) && !preserveMessageIds.has(String(messageId)))
					{
						state.builder.blockPresence.delete(String(messageId));
						state.builder.fullSnapshotIds.delete(String(messageId));
					}
				});
				state.chatCollection[chatId] = new Set(keptMessageIds);
			},
			// A message below the border is gone from the server for good, so the border only grows and
			// keeps filtering the responses that were on their way when the cleanup happened.
			setHistoryBorder: (state: MessagesState, payload: {chatId: number, lastId: number}) => {
				const { chatId, lastId } = payload;
				const currentBorder = state.historyBorderCollection[chatId] ?? 0;

				state.historyBorderCollection[chatId] = Math.max(currentBorder, lastId);
			},
			revertHistoryBorder: (
				state: MessagesState,
				payload: {chatId: number, expectedLastId: number, lastId: ?number},
			) => {
				const { chatId, expectedLastId, lastId } = payload;

				revertHistoryBorder(state, chatId, expectedLastId, lastId);
			},
			readMessages: (state: MessagesState, payload: {messageIdsToRead: number[], messageIdsToView: number[]}) => {
				const { messageIdsToRead, messageIdsToView } = payload;
				messageIdsToRead.forEach((messageId) => {
					const message = state.collection[messageId];
					if (!message)
					{
						return;
					}

					message.unread = false;
				});
				messageIdsToView.forEach((messageId) => {
					const message = state.collection[messageId];
					if (!message)
					{
						return;
					}

					message.viewed = true;
				});
			},
			// The flag means "read by somebody other than the author", so it belongs to a message of
			// any author: the audience row of a foreign message is built on it as well.
			setViewedByOthers: (state: MessagesState, payload: {ids: number[]}) => {
				const { ids } = payload;
				ids.forEach((id) => {
					const message = state.collection[id];
					if (!message || message.viewedByOthers)
					{
						return;
					}

					message.viewedByOthers = true;
				});
			},
			addLoadingMessage: (
				state: MessagesState,
				payload: {
					message: ImModelMessage,
					previousSiblingId: MessageId,
				},
			) => {
				const { message, previousSiblingId } = payload;
				state.loadingMessages[previousSiblingId] = message;
			},
			deleteLoadingMessageByMessageId: (state: MessagesState, payload: { messageId: MessageId }) => {
				const entries: Array<Array<MessageId, ImModelMessage>> = Object.entries(state.loadingMessages);
				const entry: ?Array<MessageId, ImModelMessage> = entries.find(([, message: ImModelMessage]) => {
					return message.id === payload.messageId;
				});

				if (entry)
				{
					const [previousSiblingId: MessageId] = entry;
					delete state.loadingMessages[previousSiblingId];
				}
			},
			updateLoadingMessagePreviousSiblingId: (
				state: MessagesState,
				payload: {
					oldId: MessageId,
					newId: MessageId,
				},
			) => {
				const { oldId, newId } = payload;
				const loadingMessage: ImModelMessage = state.loadingMessages[oldId];
				if (loadingMessage)
				{
					delete state.loadingMessages[oldId];
					state.loadingMessages[newId] = loadingMessage;
				}
			},
		};
	}

	#findNextLoadingMessages(message: ImModelMessage, getters: JsonObject): Array<ImModelMessage>
	{
		if (getters.hasLoadingMessageByPreviousSiblingId(message.id))
		{
			const loadingMessage: ImModelMessage = getters.getLoadingMessageByPreviousSiblingId(message.id);

			return [
				loadingMessage,
				...this.#findNextLoadingMessages(loadingMessage, getters),
			];
		}

		return [];
	}

	// A response on its way when the history was cleared still carries the removed messages; writing
	// them back would resurrect them until the page is reloaded. Every write path goes through here,
	// so a late panel or search response cannot bring them in either. A chat with no border behind it
	// was never cleared, so its response is written as it came.
	#keepAboveHistoryBorder(store, messages: ImModelMessage[]): ImModelMessage[]
	{
		return messages.filter((message: ImModelMessage) => {
			const border = store.state.historyBorderCollection[message.chatId];

			return !store.state.deletedRecentGenerationIds.has(message.id)
				&& (!isHistoryBorderKnown(border) || isMessageAboveHistoryBorder(message.id, border));
		});
	}

	// Merge with the stored message when it exists: partial payloads (e.g. a recent preview built
	// without read fields) must not reset unread/viewed of a live message to the element defaults.
	#prepareMessage(
		store,
		message: RawMessage,
		previous?: ImModelMessage,
		allowParamsBlock: boolean = true,
	): ImModelMessage
	{
		const currentMessage: ImModelMessage = previous ?? store.state.collection[message.id];
		const fields = this.#formatFields(message);
		const preparedMessage = { ...(currentMessage ?? this.getElementState()), ...fields };
		const currentState = prepareRecentGenerationState(currentMessage?.componentParams?.aiAssistantRecentState);
		const incomingState = prepareRecentGenerationState(fields.componentParams?.aiAssistantRecentState);
		const generationState = mergeRecentGenerationState(currentState, incomingState);

		if (generationState)
		{
			preparedMessage.componentParams = {
				...preparedMessage.componentParams,
				aiAssistantRecentState: generationState,
			};
		}

		const suppliedState = fields.componentParams?.aiAssistantRecentState;
		const invalidState = !Type.isUndefined(suppliedState) && !incomingState;
		if ((generationState && generationState.phase !== 'active') || invalidState)
		{
			preparedMessage[CopilotSimpleReasoningPlanField] = null;
		}

		this.#previewEvidence.set(preparedMessage, this.#preparePreviewEvidence(message, {
			currentState, incomingState, generationState, suppliedState,
		}, allowParamsBlock));

		return preparedMessage;
	}

	#preparePreviewEvidence(
		message: RawMessage,
		context: PreviewStateContext,
		allowParamsBlock: boolean,
	): PreviewEvidence
	{
		const { currentState, incomingState, generationState, suppliedState } = context;
		const suppliedMatches = Type.isUndefined(suppliedState)
			|| Boolean(incomingState && generationState
				&& incomingState.revision === generationState.revision && incomingState.phase === generationState.phase);
		const rawBlock = message.BLOCK ?? message.block
			?? (allowParamsBlock ? message.params?.BLOCK ?? message.params?.block : undefined);

		return {
			blockPresence: suppliedMatches && Type.isBoolean(rawBlock) ? (rawBlock ? 'present' : 'absent') : undefined,
			invalidateFullSnapshot: Boolean(generationState
				&& (currentState?.revision !== generationState.revision || currentState?.phase !== generationState.phase)),
		};
	}

	#applyPreviewEvidence(state: MessagesState, message: ImModelMessage): void
	{
		const evidence = this.#previewEvidence.get(message);
		if (!evidence)
		{
			return;
		}

		const key = String(message.id);
		if (evidence.blockPresence)
		{
			state.builder.blockPresence.set(key, evidence.blockPresence);
		}

		if (evidence.invalidateFullSnapshot || evidence.blockPresence === 'absent')
		{
			state.builder.fullSnapshotIds.delete(key);
		}
	}

	#recordRecentGenerationEvent(event: JsonObject): void
	{
		if (this.#recentGenerationLoadTokens.size === 0)
		{
			return;
		}

		this.#recentGenerationSequence += 1;
		this.#recentGenerationEvents.push(Runtime.clone({ ...event, sequence: this.#recentGenerationSequence }));
	}

	#recordRecentGenerationMessage(store, raw: RawMessage, prepared: ImModelMessage, builder?: JsonObject): void
	{
		if (!this.#isRecentGenerationMessage(prepared)
			&& !this.#isRecentGenerationMessage(store.state.collection[raw.id]))
		{
			return;
		}

		const fields = this.#formatFields(raw);
		const message = { id: raw.id };
		if (!Type.isUndefined(fields.componentParams))
		{
			message.componentParams = prepared.componentParams;
		}
		const phase = prepareRecentGenerationState(prepared.componentParams?.aiAssistantRecentState)?.phase;
		if (!Type.isUndefined(fields[CopilotSimpleReasoningPlanField]) || (phase && phase !== 'active'))
		{
			message[CopilotSimpleReasoningPlanField] = prepared[CopilotSimpleReasoningPlanField];
		}

		this.#recordRecentGenerationEvent({
			id: raw.id, message, builder, previewEvidence: this.#previewEvidence.get(prepared),
		});
	}

	#replayRecentGenerationEvents(store, message: ImModelMessage, builder: ?JsonObject, token: Object): JsonObject
	{
		let evidence = this.#previewEvidence.get(message);
		const result = {
			message,
			builder: builder ?? {
				params: store.state.builder.builderCollection.get(message.id) ?? { background: null },
				blocks: Runtime.clone(store.state.builder.blockCollection.get(message.id) ?? []),
				fullSnapshot: store.state.builder.fullSnapshotIds.has(String(message.id)),
			},
		};
		if (!this.#isRecentGenerationMessage(message))
		{
			return { message, builder };
		}

		const sequence = this.#recentGenerationLoadTokens.get(token);
		this.#recentGenerationEvents.forEach((event) => {
			if (event.id !== message.id || event.sequence <= sequence)
			{
				return;
			}

			if (event.message)
			{
				result.message = this.#prepareMessage(store, event.message, result.message);
				evidence = this.#mergeReplayPreviewEvidence(evidence, event.previewEvidence, result.builder);
			}

			if (event.builder && this.#canReplayRecentGenerationBuilder(result.message, event))
			{
				result.builder = Runtime.clone(event.builder);
			}
			else if (builder && event.operation)
			{
				const phase = prepareRecentGenerationState(result.message.componentParams?.aiAssistantRecentState)?.phase;
				if (!phase || phase === 'active')
				{
					result.builder = this.#replayRecentGenerationBlock(result.builder, event);
					evidence = this.#mergeReplayPreviewEvidence(evidence, event.previewEvidence, result.builder);
				}
			}
		});

		if (evidence)
		{
			this.#previewEvidence.set(result.message, evidence);
		}

		return result;
	}

	#mergeReplayPreviewEvidence(
		evidence: ?PreviewEvidence,
		eventEvidence: ?PreviewEvidence,
		builder: JsonObject,
	): ?PreviewEvidence
	{
		if (!eventEvidence)
		{
			return evidence;
		}

		if (eventEvidence.invalidateFullSnapshot || eventEvidence.blockPresence === 'absent')
		{
			Object.assign(builder, { fullSnapshot: false });
		}

		return {
			blockPresence: eventEvidence.blockPresence ?? evidence?.blockPresence,
			invalidateFullSnapshot: Boolean(evidence?.invalidateFullSnapshot || eventEvidence.invalidateFullSnapshot),
		};
	}

	#canReplayRecentGenerationBuilder(message: ImModelMessage, event: JsonObject): boolean
	{
		const current = prepareRecentGenerationState(message.componentParams?.aiAssistantRecentState);
		const incoming = prepareRecentGenerationState(event.message?.componentParams?.aiAssistantRecentState);

		return !current || Boolean(incoming && current.revision === incoming.revision && current.phase === incoming.phase);
	}

	#replayRecentGenerationBlock(builder: JsonObject, event: JsonObject): JsonObject
	{
		if (event.operation === 'set')
		{
			return Runtime.clone(event.snapshot);
		}

		const blocks = builder.blocks;
		if (event.operation === 'append')
		{
			const index = blocks.findIndex((block) => block.id === event.block.id);
			if (index >= 0)
			{
				blocks.splice(index, 1, Runtime.clone(event.block));
			}
			else
			{
				blocks.push(Runtime.clone(event.block));
			}
		}
		else
		{
			const index = blocks.findIndex((block) => block.id === event.blockId);
			if (index >= 0 && event.operation === 'update')
			{
				blocks.splice(index, 1, Runtime.clone(event.block));
			}
			else if (index >= 0 && event.operation === 'delete')
			{
				blocks.splice(index, 1);
			}
		}

		return builder;
	}

	#isRecentGenerationMessage(message: ImModelMessage): boolean
	{
		if (!message)
		{
			return false;
		}

		const supportedComponent = message.componentId === MessageComponent.aiAssistantMessage
			|| message.componentId === MessageComponent.copilotMessage;

		return Boolean(prepareRecentGenerationState(message.componentParams?.aiAssistantRecentState))
			|| (supportedComponent && Boolean(message.componentParams?.copilotProcess
				|| message.componentParams?.copilotStopped || message[CopilotSimpleReasoningPlanField]));
	}

	#formatFields(rawFields: JsonObject): JsonObject
	{
		const messageParams = Type.isPlainObject(rawFields.params) ? rawFields.params : {};
		const fields = { ...rawFields, ...messageParams };

		const formattedFields: ImModelMessage = formatFieldsWithConfig(fields, messageFieldsConfig);
		if (this.#needToSwapAuthorId(formattedFields, messageParams))
		{
			formattedFields.authorId = this.#prepareSwapAuthorId(formattedFields, messageParams);
		}

		const notDelivered = this.#computeNotDelivered(fields, messageParams);
		if (!Type.isUndefined(notDelivered))
		{
			formattedFields.notDelivered = notDelivered;
		}

		return formattedFields;
	}

	#needToSwapAuthorId(formattedFields: ImModelMessage, messageParams: JsonObject): boolean
	{
		const { NAME: name, USER_ID: userId } = messageParams;

		return Boolean(name && userId && formattedFields.authorId);
	}

	// Undefined means "no delivery parameter in this update": the caller keeps the stored value
	// so the watchdog flag (messages/update with { notDelivered: true } and no params) survives.
	#computeNotDelivered(fields: JsonObject, messageParams: JsonObject): boolean | void
	{
		if (Type.isUndefined(messageParams.SENDING))
		{
			return fields.notDelivered;
		}

		if (messageParams.SENDING !== 'Y')
		{
			return false;
		}

		const sendingTs = convertToNumber(messageParams.SENDING_TS);
		if (!(sendingTs > 0))
		{
			return false;
		}

		const threshold = this.#messageHasFiles(messageParams) ? DeliveryTimeout.WithFiles : DeliveryTimeout.Default;
		const nowInSeconds = Math.floor(Date.now() / 1000);

		return (sendingTs + threshold) < nowInSeconds;
	}

	#messageHasFiles(messageParams: JsonObject): boolean
	{
		return Type.isArrayFilled(messageParams.FILE_ID) || Type.isArrayFilled(messageParams.FILES);
	}

	#prepareSwapAuthorId(formattedFields: ImModelMessage, messageParams: JsonObject): string
	{
		const { NAME: authorName, USER_ID: userId, AVATAR: avatar } = messageParams;
		const originalAuthorId = formattedFields.authorId;
		const fakeAuthorId = convertToNumber(userId);
		const userManager = new UserManager();
		const networkId = `${UserIdNetworkPrefix}-${originalAuthorId}-${fakeAuthorId}`;
		void userManager.setUsersToModel({
			networkId,
			name: authorName,
			avatar: avatar ?? '',
		});

		return networkId;
	}

	#getMaxMessageId(messageIds: number[]): number
	{
		let maxMessageId = 0;
		messageIds.forEach((messageId) => {
			if (maxMessageId < messageId)
			{
				maxMessageId = messageId;
			}
		});

		return maxMessageId;
	}

	#findLowestMessageId(state: MessagesState, chatId: number): number
	{
		let firstId = null;
		const messages = [...state.chatCollection[chatId]];
		for (const messageId of messages)
		{
			const element = state.collection[messageId];
			if (!firstId)
			{
				firstId = element.id;
			}

			if (MessageManager.isTempMessage(element.id))
			{
				continue;
			}

			if (element.id < firstId)
			{
				firstId = element.id;
			}
		}

		return firstId;
	}

	#findMaxMessageId(state: MessagesState, chatId: number): number
	{
		let lastId = 0;
		const messages = [...state.chatCollection[chatId]];
		for (const messageId of messages)
		{
			const element = state.collection[messageId];
			if (MessageManager.isTempMessage(element.id))
			{
				continue;
			}

			if (element.id > lastId)
			{
				lastId = element.id;
			}
		}

		return lastId;
	}

	#findLastOwnMessageId(state: MessagesState, chatId: number): number
	{
		let lastOwnMessageId = 0;
		const messages = [...state.chatCollection[chatId]].sort((a, z) => z - a);
		for (const messageId of messages)
		{
			const element = state.collection[messageId];
			if (MessageManager.isTempMessage(element.id))
			{
				continue;
			}

			if (element.authorId === Core.getUserId())
			{
				lastOwnMessageId = element.id;
				break;
			}
		}

		return lastOwnMessageId;
	}

	// The mirror of #findLastOwnMessageId. Drafts and system records are skipped: neither can start
	// a user-visible unread range.
	#findLastForeignMessageId(state: MessagesState, chatId: number): number
	{
		let lastForeignMessageId = 0;
		const messages = [...state.chatCollection[chatId]].sort((a, z) => z - a);
		for (const messageId of messages)
		{
			const element = state.collection[messageId];
			if (MessageManager.isTempMessage(element.id) || element.authorId === 0)
			{
				continue;
			}

			if (element.authorId !== Core.getUserId())
			{
				lastForeignMessageId = element.id;
				break;
			}
		}

		return lastForeignMessageId;
	}

	#findLastOwnMessage(messages: ImModelMessage[]): ?ImModelMessage
	{
		for (let index = messages.length - 1; index >= 0; index--)
		{
			const message = messages[index];
			if (message.authorId === Core.getUserId())
			{
				return message;
			}
		}

		return null;
	}

	#findFirstUnread(state: MessagesState, chatId: number): number
	{
		let resultId = 0;
		for (const messageId of state.chatCollection[chatId])
		{
			const message: ImModelMessage = state.collection[messageId];
			if (message.unread)
			{
				resultId = messageId;
				break;
			}
		}

		return resultId;
	}

	#sortCollection(a: ImModelMessage, b: ImModelMessage): number
	{
		if (Utils.text.isUuidV4(a.id) && !Utils.text.isUuidV4(b.id))
		{
			return 1;
		}

		if (!Utils.text.isUuidV4(a.id) && Utils.text.isUuidV4(b.id))
		{
			return -1;
		}

		if (Utils.text.isUuidV4(a.id) && Utils.text.isUuidV4(b.id))
		{
			return a.date.getTime() - b.date.getTime();
		}

		return a.id - b.id;
	}

	#makeFakePreviousSiblingId(chatId: number): string
	{
		return `${chatId}/-1`;
	}
}
