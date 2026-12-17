import { Type, type JsonObject } from 'main.core';
import { BuilderModel, type Store, type GetterTree, type ActionTree, type MutationTree } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import {
	ChatType,
	CopilotSimpleReasoningPlanField,
	FakeDraftMessagePrefix,
	MessageComponent,
	RecentType,
	type RecentTypeItem,
	ParentChatScope,
} from 'im.v2.const';
import { prepareRecentGenerationState } from 'im.v2.lib.copilot-simple-status';
import { RecentManager } from 'im.v2.lib.recent';
import { MessageManager } from 'im.v2.lib.message';
import { MuteManager } from 'im.v2.lib.mute';

import { isHistoryBorderKnown, isMessageAboveHistoryBorder, revertHistoryBorder } from '../utils/history-border';
import { formatFieldsWithConfig } from '../utils/validate';
import { type ImModelChat, type ImModelMessage } from '../registry';

import { type RecentItem as ImModelRecentItem } from '../type/recent-item';
import { recentFieldsConfig } from './format/field-config';
import { CallsModel } from './nested-modules/calls';
import { FoldersModel } from './nested-modules/folders/folders';
import { PinnedModel } from './nested-modules/pinned/pinned';
import {
	type RawSetPayload,
	type SetPayload,
	type RawClearPayload,
	type ClearPayload,
	type GetPayload,
	type UpdatePayload,
	type RawRecentItemsPayload,
	type SetDraftPayload,
} from './types/payload-types.js';

const HIDE_EXCLUDED_SECTIONS = [RecentType.openChannel];

type RecentStore = Store<RecentState>;

type RecentState = {
	collection: { [dialogId: string]: ImModelRecentItem },
	recentIndex: IndexByParentAndType,
	hiddenChats: Set<string>,
	historyBorderCollection: { [dialogId: string]: number },
};

type IndexByParentAndType = {
	[parentChatId: string]: {
		[type: RecentTypeItem]: Set<string>,
	}
}

export class RecentModel extends BuilderModel
{
	getName(): string
	{
		return 'recent';
	}

	getNestedModules(): { [moduleName: string]: BuilderModel }
	{
		return {
			calls: CallsModel,
			folders: FoldersModel,
			pinned: PinnedModel,
		};
	}

	getState(): RecentState
	{
		return {
			collection: {},
			recentIndex: {},
			hiddenChats: new Set(),
			historyBorderCollection: {},
		};
	}

	getElementState(): ImModelRecentItem
	{
		return {
			dialogId: '0',
			messageId: 0,
			ownMessageId: 0,
			draft: {
				text: '',
				date: null,
			},
			pinned: false,
			liked: false,
			invitation: {
				isActive: false,
				originator: 0,
				canResend: false,
			},
			isFakeElement: false,
			isBirthdayPlaceholder: false,
			lastActivityDate: null,
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getGetters(): GetterTree
	{
		return {
			/** @function recent/getCollection */
			getCollection: (state: RecentState) => (payload: GetPayload): ImModelRecentItem[] => {
				const { type, parentChatId = ParentChatScope.topLevel } = payload;

				const parentGroup = state.recentIndex[parentChatId];
				if (!parentGroup)
				{
					return [];
				}

				const typeGroup = parentGroup[type];
				if (!typeGroup)
				{
					return [];
				}

				return [...typeGroup]
					.filter((dialogId) => this.store.getters['chats/get'](dialogId) && state.collection[dialogId])
					.map((dialogId) => state.collection[dialogId]);
			},
			/** @function recent/getSortedCollection */
			getSortedCollection: () => (payload: GetPayload): ImModelRecentItem[] => {
				const collection: ImModelRecentItem[] = this.store.getters['recent/getCollection'](payload);

				return this.#sortByDate(collection);
			},
			/** @function recent/getRootUnionCollection */
			getRootUnionCollection: () => (payload: { sections: RecentTypeItem[] }): ImModelRecentItem[] => {
				const { sections } = payload;

				const seenDialogIds = new Set();
				const union: ImModelRecentItem[] = [];

				sections.forEach((section: RecentTypeItem) => {
					const sectionItems: ImModelRecentItem[] = this.store.getters['recent/getCollection']({
						type: section,
					});

					sectionItems.forEach((item: ImModelRecentItem) => {
						if (seenDialogIds.has(item.dialogId) || !this.#isRootChat(item.dialogId))
						{
							return;
						}

						seenDialogIds.add(item.dialogId);
						union.push(item);
					});
				});

				return this.#sortByDate(union);
			},
			/** @function recent/isUnread */
			isUnread: () => (dialogId: string): boolean => {
				const chat: ?ImModelChat = this.store.getters['chats/get'](dialogId);
				// A chat a muted folder holds is as silent as one muted by hand, and the mode shows what is
				// left to read.
				if (!chat || MuteManager.isMutedByChatId(chat.chatId))
				{
					return false;
				}

				const { chatId } = chat;
				const hasOwnCounter = this.store.getters['counters/getCounterByChatId'](chatId) > 0;
				const hasUnreadChildren = this.store.getters['counters/getParentsWithUnreadChildren'].has(chatId);
				const isMarkedAsUnread = this.store.getters['recent/isMarkedAsUnread'](dialogId);

				return hasOwnCounter || hasUnreadChildren || isMarkedAsUnread;
			},
			/** @function recent/isMarkedAsUnread */
			isMarkedAsUnread: () => (dialogId: string): boolean => {
				const chat: ?ImModelChat = this.store.getters['chats/get'](dialogId);
				if (!chat)
				{
					return false;
				}

				// only the mark item of the message menu writes chats at once; the row menu waits for the server
				// event, which sets counters
				return chat.markedId > 0 || this.store.getters['counters/getUnreadStatus'](chat.chatId);
			},
			/** @function recent/getCollectionByIds */
			getCollectionByIds: (state: RecentState) => (dialogIds: string[]): ImModelRecentItem[] => {
				const collection = dialogIds
					.map((dialogId: string) => state.collection[dialogId])
					.filter((item: ?ImModelRecentItem) => Boolean(item) && !state.hiddenChats.has(item.dialogId));

				return this.#sortByDate(collection);
			},
			/** @function recent/getHistoryBorder */
			getHistoryBorder: (state: RecentState) => (dialogId: string): number => {
				return state.historyBorderCollection[dialogId] ?? 0;
			},
			/** @function recent/get */
			get: (state: RecentState) => (dialogId: string): ?ImModelRecentItem => {
				if (!state.collection[dialogId])
				{
					return null;
				}

				return state.collection[dialogId];
			},
			/** @function recent/getMessage */
			getMessage: (state: RecentState) => (dialogId: string): ?ImModelMessage => {
				const element = state.collection[dialogId];
				if (!element)
				{
					return null;
				}

				return this.#getMessage(element.messageId);
			},
			/** @function recent/getOwnMessage */
			getOwnMessage: (state: RecentState) => (dialogId: string): ?ImModelMessage => {
				const element = state.collection[dialogId];
				if (!element)
				{
					return null;
				}

				return this.#getMessage(element.ownMessageId);
			},
			/** @function recent/getShownChatId */
			getShownChatId: (state: RecentState) => (dialogId: string): number => {
				const element = state.collection[dialogId];
				if (!element)
				{
					return 0;
				}

				const shownChatId = this.#getMessage(element.messageId)?.chatId;
				if (shownChatId > 0)
				{
					return shownChatId;
				}

				if (Number(element.messageId) === Number(element.ownMessageId))
				{
					return this.store.getters['chats/get'](dialogId)?.chatId ?? 0;
				}

				return 0;
			},
			/** @function recent/hasInCollection */
			hasInCollection: (state: RecentState) => (payload: GetPayload & { dialogId: string }): boolean => {
				const { dialogId, type, parentChatId = ParentChatScope.topLevel } = payload;

				const parentGroup = state.recentIndex[parentChatId];
				if (!parentGroup)
				{
					return false;
				}

				const typeGroup = parentGroup[type];
				if (!typeGroup)
				{
					return false;
				}

				return typeGroup.has(dialogId);
			},
		};
	}

	/* eslint-disable no-param-reassign */
	/* eslint-disable-next-line max-lines-per-function */
	getActions(): ActionTree
	{
		return {
			/** @function recent/recordGenerationPointerEvent */
			recordGenerationPointerEvent: (store: RecentStore, payload: { dialogId: string, fields: JsonObject }) => {
				const fields = this.#getGenerationPointerFields(payload.fields);
				if (Object.keys(fields).length > 0)
				{
					void this.store.dispatch('messages/recordRecentGenerationPointerEvent', {
						dialogId: String(payload.dialogId),
						fields,
					});
				}
			},
			/** @function recent/mergeGenerationLoadSnapshot */
			mergeGenerationLoadSnapshot: (
				store: RecentStore,
				payload: { items: JsonObject[], loadToken?: Object },
			): JsonObject[] => {
				const { items, loadToken } = payload;
				const events = this.store.getters['messages/getRecentGenerationPointerEvents'](loadToken);

				return items.map((item) => {
					const dialogId = String(item.dialogId ?? item.id);
					const hasGenerationEvent = events.some((event) => (
						event.dialogId === dialogId && this.#hasGenerationPointerState(event.fields)
					));
					if (!this.#isGenerationPointerCandidate(item, dialogId) && !hasGenerationEvent)
					{
						return item;
					}

					const merged = { ...item };
					if (Type.isUndefined(loadToken) || loadToken === null)
					{
						const known = this.#getGenerationPointerFields(store.state.collection[dialogId]);
						Object.keys(this.#getGenerationPointerFields(item)).forEach((field) => {
							if (Object.hasOwn(known, field))
							{
								merged[field] = known[field];
							}
						});
					}
					else
					{
						events.forEach((event) => {
							if (event.dialogId === dialogId)
							{
								Object.assign(merged, event.fields);
							}
						});
					}

					return merged;
				});
			},
			/** @function recent/setCollection */
			setCollection: async (store: RecentStore, payload: RawSetPayload) => {
				const { type, items, parentChatId = ParentChatScope.topLevel } = payload;

				const itemIds = await Core.getStore().dispatch('recent/set', items);

				const setPayload = { parentChatId, type, itemIds };
				store.commit('setIndex', setPayload);

				const needToAddRootItem = RecentManager.isTypeWithNestedChats(type) && parentChatId > 0;
				if (needToAddRootItem)
				{
					store.commit('setIndex', { ...setPayload, parentChatId: ParentChatScope.topLevel });
				}

				this.#restoreHiddenOnReappear(store, type, itemIds);
			},
			/** @function recent/clearCollection */
			clearCollection: async (store: RecentStore, payload: RawClearPayload) => {
				const { type, parentChatId = ParentChatScope.topLevel } = payload;

				store.commit('clearCollection', { parentChatId, type });
			},
			/** @function recent/clearByDialogId */
			clearByDialogId: async (store: RecentStore, payload: RawClearPayload & { dialogId: string }) => {
				const { dialogId, type, parentChatId = ParentChatScope.topLevel } = payload;

				store.commit('clearByDialogId', { dialogId, type, parentChatId });

				const needToClearRootItem = RecentManager.isTypeWithNestedChats(type) && parentChatId > 0;
				if (needToClearRootItem)
				{
					store.commit('clearByDialogId', { dialogId, type, parentChatId: ParentChatScope.topLevel });
				}
			},
			/** @function recent/set */
			set: (store: RecentStore, payload: RawRecentItemsPayload): string[] => {
				if (!Type.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				const itemsToUpdate = [];
				const itemsToAdd = [];

				for (const rawElement of payload)
				{
					const element = this.#formatFields(rawElement);
					if (this.#isBehindHistoryBorder(store.state, element.dialogId, element.messageId))
					{
						continue;
					}

					const existingItem = store.state.collection[element.dialogId];
					if (existingItem)
					{
						itemsToUpdate.push({ dialogId: existingItem.dialogId, fields: element });

						continue;
					}

					itemsToAdd.push({ ...this.getElementState(), ...element });
				}

				store.commit('add', itemsToAdd);
				store.commit('update', itemsToUpdate);

				return [...itemsToAdd, ...itemsToUpdate].map((item) => item.dialogId);
			},
			/** @function recent/update */
			update: (store: RecentStore, payload: UpdatePayload) => {
				const { dialogId, fields } = payload;
				const existingItem: ImModelRecentItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				store.commit('update', {
					dialogId,
					fields: this.#formatFields(fields),
				});
			},
			/** @function recent/pin */
			pin: (store: RecentStore, payload: { dialogId: string | number, action: boolean }) => {
				const { dialogId, action } = payload;
				const existingItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				store.commit('update', {
					dialogId,
					fields: { pinned: action },
				});
			},
			/** @function recent/like */
			like: (store: RecentStore, payload: { dialogId: string | number, messageId: number, liked: boolean }) => {
				const { dialogId, messageId, liked } = payload;
				const existingItem: ImModelRecentItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				const isLastMessage = existingItem.messageId === Number.parseInt(messageId, 10);
				const isExactMessageLiked = !Type.isUndefined(messageId) && liked === true;
				if (isExactMessageLiked && !isLastMessage)
				{
					return;
				}

				store.commit('update', {
					dialogId,
					fields: { liked: liked === true },
				});
			},
			/** @function recent/setDraft */
			setDraft: (store: RecentStore, payload: SetDraftPayload) => {
				const { dialogId, text, addFakeItems = true } = payload;
				const isRemovingDraft = !Type.isStringFilled(text);
				if (isRemovingDraft && this.#shouldDeleteItemWithDraft(payload))
				{
					void Core.getStore().dispatch('recent/hide', { dialogId });

					return;
				}

				const hasRecentItem = Core.getStore().getters['recent/hasInCollection']({
					dialogId,
					type: RecentType.default,
				});

				const needsFakeItem = !hasRecentItem && !isRemovingDraft;
				if (needsFakeItem && addFakeItems)
				{
					this.#handleFakeItemWithDraft(payload, store);
				}

				const existingItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				void Core.getStore().dispatch('recent/update', {
					dialogId,
					fields: {
						draft: { text: text.toString() },
					},
				});
			},
			/** @function recent/hide */
			hide: (store: RecentStore, payload: { dialogId: string | number }) => {
				const { dialogId } = payload;
				const existingItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				store.commit('removeFromCollections', { dialogId });
				store.commit('setHiddenStatus', { ids: [existingItem.dialogId], hidden: true });
			},
			/** @function recent/setHiddenStatus */
			setHiddenStatus: (store: RecentStore, payload: { ids: string[], hidden: boolean }) => {
				store.commit('setHiddenStatus', payload);
			},
			/** @function recent/setHistoryBorder */
			setHistoryBorder: (store: RecentStore, payload: { dialogId: string | number, lastId: number }) => {
				const { dialogId, lastId } = payload;
				if (!isHistoryBorderKnown(lastId))
				{
					return;
				}

				store.commit('setHistoryBorder', { dialogId, lastId });
			},
			/** @function recent/revertHistoryBorder */
			revertHistoryBorder: (
				store: RecentStore,
				payload: { dialogId: string | number, expectedLastId: number, lastId: ?number },
			) => {
				store.commit('revertHistoryBorder', payload);
			},
			/**
			 * @function recent/clearHistory
			 * A cleanup takes the row of the chat down unless the row names a message the cleanup kept:
			 * one that arrived above the border, or one still being sent, which has no server id to hold
			 * against the border and which the cleanup never touches. The border is remembered either
			 * way, for the responses that were on their way when the cleanup happened.
			 */
			clearHistory: (store: RecentStore, payload: { dialogId: string | number, lastId: ?number }) => {
				const { dialogId, lastId } = payload;
				if (isHistoryBorderKnown(lastId))
				{
					store.commit('setHistoryBorder', { dialogId, lastId });
				}

				const existingItem = store.state.collection[dialogId];
				if (!existingItem || isMessageAboveHistoryBorder(existingItem.messageId, lastId))
				{
					return;
				}

				store.commit('delete', { dialogId });
			},
			/** @function recent/delete */
			delete: (store: RecentStore, payload: { dialogId: string | number }) => {
				const { dialogId } = payload;
				const existingItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				store.commit('delete', { dialogId });
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			setIndex: (state: RecentState, payload: SetPayload) => {
				const { parentChatId, type, itemIds } = payload;
				const index = state.recentIndex;

				if (!index[parentChatId])
				{
					index[parentChatId] = {};
				}

				const parentGroup = index[parentChatId];
				if (!parentGroup[type])
				{
					parentGroup[type] = new Set();
				}

				const typeGroup = parentGroup[type];
				itemIds.forEach((dialogId) => {
					typeGroup.add(dialogId);
				});
			},
			clearCollection: (state: RecentState, payload: ClearPayload) => {
				const { parentChatId, type } = payload;

				delete state.recentIndex[parentChatId]?.[type];
			},
			clearByDialogId: (state: RecentState, payload: ClearPayload & { dialogId: string }) => {
				const { parentChatId, type, dialogId } = payload;

				state.recentIndex[parentChatId]?.[type]?.delete(dialogId);
			},
			add: (state: RecentState, payload: ImModelRecentItem[] | ImModelRecentItem) => {
				if (!Type.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload.forEach((item) => {
					state.collection[item.dialogId] = item;
				});
			},
			update: (state: RecentState, payload: UpdatePayload | UpdatePayload[]) => {
				if (!Type.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload.forEach(({ dialogId, fields }) => {
					if (!this.#shouldApplyUpdate(dialogId, fields))
					{
						return;
					}

					const currentElement = state.collection[dialogId];
					state.collection[dialogId] = { ...currentElement, ...fields };
				});
			},
			setHiddenStatus: (state: RecentState, payload: { ids: string[], hidden: boolean }) => {
				const { ids, hidden } = payload;
				ids.forEach((dialogId) => {
					if (hidden)
					{
						state.hiddenChats.add(dialogId);
					}
					else
					{
						state.hiddenChats.delete(dialogId);
					}
				});
			},
			removeFromCollections: (state: RecentState, payload: { dialogId: string }) => {
				const { dialogId } = payload;

				const collections = this.#getAllCollections(state, HIDE_EXCLUDED_SECTIONS);

				collections.forEach((idSet) => idSet.delete(dialogId));
			},
			delete: (state: RecentState, payload: { dialogId: string }) => {
				const { dialogId } = payload;

				delete state.collection[dialogId];
			},
			// A message below the border is gone from the server for good, so the border only grows and
			// keeps filtering the responses that were on their way when the cleanup happened.
			setHistoryBorder: (state: RecentState, payload: { dialogId: string | number, lastId: number }) => {
				const { dialogId, lastId } = payload;

				state.historyBorderCollection[dialogId] = Math.max(state.historyBorderCollection[dialogId] ?? 0, lastId);
			},
			revertHistoryBorder: (
				state: RecentState,
				payload: { dialogId: string | number, expectedLastId: number, lastId: ?number },
			) => {
				const { dialogId, expectedLastId, lastId } = payload;

				revertHistoryBorder(state, dialogId, expectedLastId, lastId);
			},
		};
	}

	/**
	 * A recent response formed before a cleanup names the message the cleanup removed, so writing it
	 * back would return the cleared chat to the list with its old preview. A row that names no message
	 * of its own - an invitation, a birthday placeholder, a draft - is not bound by the border.
	 */
	#isBehindHistoryBorder(state: RecentState, dialogId: string, messageId: number | string): boolean
	{
		const border = state.historyBorderCollection[dialogId];
		const namesServerMessage = messageId > 0;

		return isHistoryBorderKnown(border) && namesServerMessage && !isMessageAboveHistoryBorder(messageId, border);
	}

	#formatFields(rawFields: JsonObject): Partial<ImModelRecentItem>
	{
		const options = Type.isPlainObject(rawFields.options) ? rawFields.options : {};
		const fields = { ...rawFields, ...options };

		return formatFieldsWithConfig(fields, recentFieldsConfig);
	}

	#shouldApplyUpdate(dialogId: string, fields: Partial<ImModelRecentItem>): boolean
	{
		// if we already got chat - we should not update it with fake user chat
		// (unless it's an accepted invitation or fake user with real message)
		const hasRecentItem = Core.getStore().getters['recent/hasInCollection']({
			dialogId,
			type: RecentType.default,
		});

		if (!hasRecentItem)
		{
			return true;
		}

		const isFakeElement = fields.isFakeElement && MessageManager.isTempMessage(fields.messageId);
		if (!isFakeElement)
		{
			return true;
		}

		return Boolean(fields.invitation);
	}

	#restoreHiddenOnReappear(store: RecentStore, type: RecentTypeItem, itemIds: string[]): void
	{
		if (HIDE_EXCLUDED_SECTIONS.includes(type))
		{
			return;
		}

		store.commit('setHiddenStatus', { ids: itemIds, hidden: false });
	}

	#getAllCollections(state: RecentState, excludeTypes: RecentTypeItem[] = []): Set<string>[]
	{
		const result = [];

		Object.values(state.recentIndex).forEach((parentGroup) => {
			Object.entries(parentGroup).forEach(([recentType, idSet]) => {
				if (excludeTypes.includes(recentType))
				{
					return;
				}

				result.push(idSet);
			});
		});

		return result;
	}

	// the top-level bucket also holds nested chats propagated by setCollection, so the real level lives in chats
	#isRootChat(dialogId: string): boolean
	{
		const chat: ?ImModelChat = this.store.getters['chats/get'](dialogId);

		return chat?.parentChatId === ParentChatScope.topLevel;
	}

	#getGenerationPointerFields(raw: JsonObject): JsonObject
	{
		const fields = {};
		if (Type.isPlainObject(raw))
		{
			['messageId', 'ownMessageId'].forEach((field) => {
				if (Object.hasOwn(raw, field) && !Type.isUndefined(raw[field]))
				{
					fields[field] = raw[field];
				}
			});
		}

		return fields;
	}

	#isGenerationPointerCandidate(item: JsonObject, dialogId: string): boolean
	{
		return ['messageId', 'ownMessageId'].some((field) => {
			const id = item[field];
			if (!id || id === '0')
			{
				return false;
			}

			const message = this.store.getters['messages/getById'](id);
			if (!message)
			{
				return this.store.getters['chats/get'](dialogId)?.type === ChatType.copilot;
			}

			return message.componentId === MessageComponent.aiAssistantMessage
				|| message.componentId === MessageComponent.copilotMessage
				|| Boolean(prepareRecentGenerationState(message.componentParams?.aiAssistantRecentState))
				|| Boolean(message.componentParams?.copilotProcess || message.componentParams?.copilotStopped
					|| message[CopilotSimpleReasoningPlanField]);
		});
	}

	#hasGenerationPointerState(item: JsonObject): boolean
	{
		return ['messageId', 'ownMessageId'].some((field) => {
			const message = this.store.getters['messages/getById'](item[field]);

			return Boolean(prepareRecentGenerationState(message?.componentParams?.aiAssistantRecentState)
				|| message?.componentParams?.copilotProcess || message?.componentParams?.copilotStopped
				|| message?.[CopilotSimpleReasoningPlanField]);
		});
	}

	#getMessage(messageId: number | string): ImModelMessage
	{
		return Core.getStore().getters['messages/getById'](messageId);
	}

	#handleFakeItemWithDraft(payload: SetDraftPayload): void
	{
		const recentItem = { ...this.getElementState(), ...this.#prepareFakeItemWithDraft(payload) };

		void Core.getStore().dispatch('recent/setCollection', {
			type: RecentType.default,
			items: [recentItem],
		});
	}

	#prepareFakeItemWithDraft(payload: SetDraftPayload): Partial<ImModelRecentItem>
	{
		const messageId = this.#createFakeMessageForDraft(payload.dialogId);

		return this.#formatFields({
			dialogId: payload.dialogId.toString(),
			draft: { text: payload.text.toString() },
			messageId,
		});
	}

	#createFakeMessageForDraft(dialogId: string): string
	{
		const messageId = `${FakeDraftMessagePrefix}-${dialogId}`;
		void Core.getStore().dispatch('messages/store', { id: messageId, date: new Date() });

		return messageId;
	}

	#shouldDeleteItemWithDraft(payload: SetDraftPayload): boolean
	{
		const existingItem = Core.getStore().getters['recent/get'](payload.dialogId);

		return existingItem
			&& !Type.isStringFilled(payload.text)
			&& existingItem.messageId.toString().startsWith(FakeDraftMessagePrefix)
		;
	}

	// The sort date is read from the store, so it is taken once per row and not once per comparison.
	#sortByDate(items: ImModelRecentItem[]): ImModelRecentItem[]
	{
		const sortDates: Map<string, ?Date> = new Map(
			items.map((item: ImModelRecentItem) => [item.dialogId, RecentManager.getSortDate(item.dialogId)]),
		);

		return [...items].sort((a: ImModelRecentItem, b: ImModelRecentItem) => {
			const dateA = sortDates.get(a.dialogId);
			const dateB = sortDates.get(b.dialogId);

			if (dateA?.getTime() === dateB?.getTime())
			{
				return a.dialogId > b.dialogId ? 1 : -1;
			}

			return dateB - dateA;
		});
	}
}
