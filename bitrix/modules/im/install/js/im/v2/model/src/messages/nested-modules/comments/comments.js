import { Type } from 'main.core';
import { BuilderModel } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { CommentsLayout } from 'im.v2.const';
import { formatFieldsWithConfig } from 'im.v2.model';

import { commentFieldsConfig } from './format/field-config';

import type { JsonObject } from 'main.core';
import type { ActionTree, MutationTree, GetterTree } from 'ui.vue3.vuex';
import type { CommentsLayoutType } from 'im.v2.const';
import type { ImModelCommentInfo, ImModelMessage } from 'im.v2.model';
import type { RawCommentInfo } from 'im.v2.provider.service.types';

const LAST_USERS_TO_SHOW = 3;

type CommentsLayoutState = {
	mode: CommentsLayoutType,
	parentDialogId: string,
	postId: number,
	// The thread has one surface - the panel of the sidebar - and two widths. This says which of the
	// two it is at; the overlay of the channel comments has no second width and stays false.
	expanded: boolean,
};

type CommentsState = {
	collection: {
		[messageId: string]: ImModelCommentInfo
	},
	messageIdByChatId: Map<number, number>,
	layout: CommentsLayoutState
};

export class CommentsModel extends BuilderModel
{
	getState(): CommentsState
	{
		return {
			collection: {},
			messageIdByChatId: new Map(),
			layout: this.#getClosedLayout(),
		};
	}

	getElementState(): ImModelCommentInfo
	{
		return {
			chatId: 0,
			lastUserIds: [],
			messageCount: 0,
			replyCount: 0,
			messageId: 0,
			isUserSubscribed: false,
		};
	}

	getGetters(): GetterTree
	{
		return {
			/** @function messages/comments/getByMessageId */
			getByMessageId: (state: CommentsState) => (messageId: number): ?ImModelCommentInfo => {
				return state.collection[messageId] ?? this.getElementState();
			},
			/** @function messages/comments/getMessageIdByChatId */
			getMessageIdByChatId: (state: CommentsState) => (chatId: number): ?number => {
				if (chatId > 0)
				{
					return state.messageIdByChatId.get(chatId);
				}

				// A cell of a post without a discussion carries chatId 0 - a subscription flag alone
				// creates one. The walk answered with the first of them, and so does this branch.
				return Object.values(state.collection).find((item: ImModelCommentInfo) => {
					return item.chatId === chatId;
				})?.messageId;
			},
			/** @function messages/comments/isUserSubscribed */
			isUserSubscribed: (state: CommentsState) => (messageId: number): boolean => {
				const element = state.collection[messageId];
				if (!element && this.#isMessageAuthor(messageId))
				{
					return true;
				}

				return element?.isUserSubscribed ?? false;
			},
			/** @function messages/comments/areOpened */
			areOpened: (state: CommentsState): boolean => {
				return state.layout.mode === CommentsLayout.channelOverlay;
			},
			/** @function messages/comments/areOpenedForChannel */
			areOpenedForChannel: (state: CommentsState) => (channelDialogId: string): boolean => {
				return state.layout.mode === CommentsLayout.channelOverlay
					&& state.layout.parentDialogId === channelDialogId;
			},
			/** @function messages/comments/areOpenedForChannelPost */
			areOpenedForChannelPost: (state: CommentsState) => (postId: number): boolean => {
				return state.layout.mode !== CommentsLayout.none && state.layout.postId === postId;
			},
			/** @function messages/comments/getOpenedChannelId */
			getOpenedChannelId: (state: CommentsState): string => {
				if (state.layout.mode !== CommentsLayout.channelOverlay)
				{
					return '';
				}

				return state.layout.parentDialogId;
			},
			/** @function messages/comments/isThreadPanelOpened */
			isThreadPanelOpened: (state: CommentsState): boolean => {
				return state.layout.mode === CommentsLayout.threadPanel;
			},
			/** @function messages/comments/isThreadPanelOpenedForParent */
			isThreadPanelOpenedForParent: (state: CommentsState) => (parentDialogId: string): boolean => {
				return state.layout.mode === CommentsLayout.threadPanel
					&& state.layout.parentDialogId === parentDialogId;
			},
			/** @function messages/comments/getOpenedThreadPostId */
			getOpenedThreadPostId: (state: CommentsState): number => {
				if (state.layout.mode !== CommentsLayout.threadPanel)
				{
					return 0;
				}

				return state.layout.postId;
			},
			/** @function messages/comments/isThreadPanelExpanded */
			isThreadPanelExpanded: (state: CommentsState): boolean => {
				return state.layout.mode === CommentsLayout.threadPanel && state.layout.expanded;
			},
			/**
			 * Asked by the layout of a chat: the panel widens over the feed of its own parent, and every
			 * other chat on the page keeps its ordinary two columns.
			 *
			 * @function messages/comments/isThreadPanelExpandedForParent
			 */
			isThreadPanelExpandedForParent: (state: CommentsState) => (parentDialogId: string): boolean => {
				return state.layout.mode === CommentsLayout.threadPanel
					&& state.layout.parentDialogId === parentDialogId
					&& state.layout.expanded;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function messages/comments/set */
			set: (store, rawPayload: RawCommentInfo[] | RawCommentInfo) => {
				let payload = rawPayload;
				if (!payload)
				{
					return;
				}

				if (!Array.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload = payload.map((item: RawCommentInfo) => {
					const currentItem: ImModelCommentInfo = store.state.collection[item.messageId];
					if (currentItem)
					{
						return { ...currentItem, ...this.#formatFields(item) };
					}

					return {
						...this.getElementState(),
						isUserSubscribed: this.#isMessageAuthor(item.messageId),
						...this.#formatFields(item),
					};
				});

				store.commit('set', payload);
			},
			/** @function messages/comments/setLastUser */
			setLastUser: (store, payload: { messageId: number, newUserId: number }) => {
				const { messageId, newUserId } = payload;
				const currentItem = store.state.collection[messageId];
				if (!currentItem || newUserId === 0)
				{
					return;
				}

				store.commit('setLastUser', payload);
			},
			/** @function messages/comments/subscribe */
			subscribe: (store, messageId: number) => {
				Core.getStore().dispatch('messages/comments/set', {
					messageId,
					isUserSubscribed: true,
				});
			},
			/** @function messages/comments/unsubscribe */
			unsubscribe: (store, messageId: number) => {
				Core.getStore().dispatch('messages/comments/set', {
					messageId,
					isUserSubscribed: false,
				});
			},
			/** @function messages/comments/setOpened */
			setOpened: (store, payload: { channelDialogId: string, commentsPostId: number }) => {
				store.commit('setOpened', payload);
			},
			/** @function messages/comments/setClosed */
			setClosed: (store) => {
				if (store.state.layout.mode !== CommentsLayout.channelOverlay)
				{
					return;
				}

				store.commit('setClosed');
			},
			/** @function messages/comments/setThreadPanelOpened */
			setThreadPanelOpened: (store, payload: { parentDialogId: string, postId: number }) => {
				store.commit('setThreadPanelOpened', payload);
			},
			/** @function messages/comments/setThreadPanelClosed */
			setThreadPanelClosed: (store) => {
				if (store.state.layout.mode !== CommentsLayout.threadPanel)
				{
					return;
				}

				store.commit('setClosed');
			},
			/** @function messages/comments/setThreadPanelExpanded */
			setThreadPanelExpanded: (store, expanded: boolean) => {
				if (store.state.layout.mode !== CommentsLayout.threadPanel)
				{
					return;
				}

				store.commit('setThreadPanelExpanded', expanded);
			},
		};
	}

	/* eslint-disable no-param-reassign */
	getMutations(): MutationTree
	{
		return {
			set: (state: CommentsState, payload: RawCommentInfo[]) => {
				payload.forEach((item) => {
					const previousChatId = state.collection[item.messageId]?.chatId;
					state.collection[item.messageId] = item;

					// the chat of a discussion is known only from the moment the server names it
					if (previousChatId > 0 && previousChatId !== item.chatId)
					{
						state.messageIdByChatId.delete(previousChatId);
					}

					if (item.chatId > 0)
					{
						state.messageIdByChatId.set(item.chatId, item.messageId);
					}
				});
			},
			setLastUser: (state: CommentsState, payload: { messageId: number, newUserId: number }) => {
				const { messageId, newUserId } = payload;
				const { lastUserIds: currentUsers } = state.collection[messageId];
				if (currentUsers.includes(newUserId))
				{
					return;
				}

				if (currentUsers.length < LAST_USERS_TO_SHOW)
				{
					currentUsers.unshift(newUserId);

					return;
				}

				currentUsers.pop();
				currentUsers.unshift(newUserId);
			},
			setOpened: (state: CommentsState, payload: { channelDialogId: string, commentsPostId: number }) => {
				const { channelDialogId, commentsPostId } = payload;

				state.layout = {
					mode: CommentsLayout.channelOverlay,
					parentDialogId: channelDialogId,
					postId: commentsPostId,
					expanded: false,
				};
			},
			setThreadPanelOpened: (state: CommentsState, payload: { parentDialogId: string, postId: number }) => {
				const { parentDialogId, postId } = payload;

				state.layout = {
					mode: CommentsLayout.threadPanel,
					parentDialogId,
					postId,
					// a thread just opened is the narrow panel, whatever width the previous one was at
					expanded: false,
				};
			},
			setThreadPanelExpanded: (state: CommentsState, expanded: boolean) => {
				state.layout = { ...state.layout, expanded };
			},
			setClosed: (state: CommentsState) => {
				state.layout = this.#getClosedLayout();
			},
		};
	}

	#getClosedLayout(): CommentsLayoutState
	{
		return {
			mode: CommentsLayout.none,
			parentDialogId: '',
			postId: 0,
			expanded: false,
		};
	}

	#formatFields(fields: JsonObject): JsonObject
	{
		return formatFieldsWithConfig(fields, commentFieldsConfig);
	}

	#isMessageAuthor(messageId: number): boolean
	{
		const message: ImModelMessage = Core.getStore().getters['messages/getById'](messageId);

		return message?.authorId === Core.getUserId();
	}
}
