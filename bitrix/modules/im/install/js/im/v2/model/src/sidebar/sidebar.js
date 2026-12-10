import { Type } from 'main.core';
import { BuilderModel } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';

import { LinksModel } from './nested-modules/links/links';
import { FavoritesModel } from './nested-modules/favorites/favorites';
import { MembersModel } from './nested-modules/members';
import { MessageSearchModel } from './nested-modules/message-search/message-search';
import { TasksModel } from './nested-modules/tasks/tasks';
import { ThreadsModel } from './nested-modules/threads/threads';
import { MeetingsModel } from './nested-modules/meeting/meeting';
import { FilesModel } from './nested-modules/files/files';
import { MultidialogModel } from './nested-modules/multidialog/multidialog';
import { SharedLinkModel } from './nested-modules/shared-link/shared-link';

import type { GetterTree, ActionTree, MutationTree, NestedModuleTree } from 'ui.vue3.vuex';

type SidebarState = {
	initedList: Set<number>,
	isFilesMigrated: boolean,
	isLinksMigrated: boolean,
};

// panels that list what hangs off chat messages, so a cleared history takes all of them down
const HISTORY_BOUND_PANELS = ['files', 'links', 'favorites', 'tasks', 'meetings', 'messageSearch'];
// of those, the panels that keep items of their own and so remember the border of the cleanup
const HISTORY_BORDER_PANELS = ['files', 'links', 'favorites', 'tasks', 'meetings'];

/* eslint-disable no-param-reassign */
export class SidebarModel extends BuilderModel
{
	getName(): string
	{
		return 'sidebar';
	}

	getNestedModules(): NestedModuleTree
	{
		return {
			members: MembersModel,
			links: LinksModel,
			favorites: FavoritesModel,
			tasks: TasksModel,
			threads: ThreadsModel,
			meetings: MeetingsModel,
			files: FilesModel,
			multidialog: MultidialogModel,
			messageSearch: MessageSearchModel,
			sharedLink: SharedLinkModel,
		};
	}

	getState(): SidebarState
	{
		return {
			initedList: new Set(),
			isFilesMigrated: false,
			isLinksMigrated: false,
		};
	}

	getGetters(): GetterTree
	{
		return {
			/** @function sidebar/isInited */
			isInited: (state: SidebarState) => (chatId: number): boolean => {
				return state.initedList.has(chatId);
			},
			/** @function sidebar/hasHistoryLimit */
			hasHistoryLimit: () => (chatId: number): boolean => {
				const limitsByPanel = [
					'sidebar/links/isHistoryLimitExceeded',
					'sidebar/files/isHistoryLimitExceeded',
					'sidebar/favorites/isHistoryLimitExceeded',
					'sidebar/meetings/isHistoryLimitExceeded',
					'sidebar/tasks/isHistoryLimitExceeded',
					'sidebar/messageSearch/isHistoryLimitExceeded',
				].map((getterName) => Core.getStore().getters[getterName](chatId));

				return limitsByPanel.some((hasLimit) => hasLimit);
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function sidebar/clear */
			clear: (store, payload: {chatId: number, lastId?: number}) => {
				const { chatId, lastId } = payload;

				HISTORY_BOUND_PANELS.forEach((panel) => {
					store.dispatch(`${panel}/clear`, { chatId, lastId });
				});
			},
			/** @function sidebar/revertHistoryBorder */
			revertHistoryBorder: (store, payload: {chatId: number, expectedLastId: number, lastId: ?number}) => {
				HISTORY_BORDER_PANELS.forEach((panel) => {
					store.dispatch(`${panel}/revertHistoryBorder`, payload);
				});
			},
			/** @function sidebar/setInited */
			setInited: (store, chatId: number) => {
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('setInited', chatId);
			},
			/** @function sidebar/resetInited */
			resetInited: (store, chatId: number) => {
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('resetInited', chatId);
			},
			/** @function sidebar/setFilesMigrated */
			setFilesMigrated: (store, value: boolean) => {
				if (!Type.isBoolean(value))
				{
					return;
				}

				store.commit('setFilesMigrated', value);
			},
			/** @function sidebar/setLinksMigrated */
			setLinksMigrated: (store, value: boolean) => {
				if (!Type.isBoolean(value))
				{
					return;
				}

				store.commit('setLinksMigrated', value);
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			setInited: (state: SidebarState, chatId: number) => {
				state.initedList.add(chatId);
			},
			// a chat taken off the list makes the panels request their data from the server again
			resetInited: (state: SidebarState, chatId: number) => {
				state.initedList.delete(chatId);
			},
			setFilesMigrated: (state: SidebarState, payload: boolean) => {
				state.isFilesMigrated = payload;
			},
			setLinksMigrated: (state: SidebarState, payload: boolean) => {
				state.isLinksMigrated = payload;
			},
		};
	}
}
