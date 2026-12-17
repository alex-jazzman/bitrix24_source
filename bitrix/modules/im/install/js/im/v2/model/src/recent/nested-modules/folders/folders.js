import { BuilderModel, type ActionTree, type MutationTree, type GetterTree } from 'ui.vue3.vuex';
import { Type, type JsonObject } from 'main.core';

import {
	FolderType,
	ParentChatScope,
	UnmutableSystemFolderCodes,
	type ParentChatIdType,
	type RecentTypeItem,
	type SystemFolderCodeItem,
} from 'im.v2.const';
import { FolderManager } from 'im.v2.lib.folder';
import {
	formatFieldsWithConfig,
	type ImModelFolder,
	type ImModelFolderChat,
	type ImModelFolderDefinition,
} from 'im.v2.model';

import { folderFieldsConfig } from './format/field-config';

type FoldersState = {
	collection: {
		[folderId: string]: ImModelFolder
	},
	// The order belongs to the registry and not to a folder: an event about one folder carries none of
	// it, so nothing but a change of the list moves a folder along the rail.
	sortedIds: number[],
};

export class FoldersModel extends BuilderModel
{
	getState(): FoldersState
	{
		return {
			collection: {},
			sortedIds: [],
		};
	}

	getGetters(): GetterTree
	{
		return {
			// The whole registry in the order of the server. Outside the model the list is asked about
			// something in particular - the getters below answer those questions.
			/** @function recent/folders/getList */
			getList: (state: FoldersState): ImModelFolder[] => {
				return state.sortedIds
					.filter((folderId) => state.collection[folderId])
					.map((folderId) => state.collection[folderId]);
			},
			// The collection deliberately holds folders that must never reach the rail, and what keeps one
			// away is answered by `FolderManager.isFolderVisible` - the single home of that rule.
			/** @function recent/folders/getVisibleList */
			getVisibleList: (state: FoldersState, getters): ImModelFolder[] => {
				return getters.getList.filter((folder: ImModelFolder) => FolderManager.isFolderVisible(folder));
			},
			// Whose decision it was, not whether the folder is visible: the hidden section offers to bring
			// a folder back, and only the one the person took away can come back.
			/** @function recent/folders/getHiddenList */
			getHiddenList: (state: FoldersState, getters): ImModelFolder[] => {
				return getters.getList.filter((folder: ImModelFolder) => {
					return !folder.hiddenBySystem && folder.hiddenByUser;
				});
			},
			// Visibility is no part of this question: a hidden personal folder would still hold its place
			// against the creation limit.
			/** @function recent/folders/getPersonalList */
			getPersonalList: (state: FoldersState, getters): ImModelFolder[] => {
				return getters.getList.filter((folder: ImModelFolder) => folder.type === FolderType.personal);
			},
			/** @function recent/folders/getById */
			getById: (state: FoldersState) => (folderId: number): ImModelFolder => {
				return state.collection[folderId];
			},
			/** @function recent/folders/getByCode */
			getByCode: (state: FoldersState) => (code: string): ImModelFolder | null => {
				if (!Type.isStringFilled(code))
				{
					return null;
				}

				return Object.values(state.collection).find((folder) => folder.code === code) ?? null;
			},
			// A composite folder is recognized by the shape of its definition, not by its code:
			// its content is a union of the sections of the folders it unites.
			/** @function recent/folders/isComposite */
			isComposite: (state: FoldersState) => (folderId: number): boolean => {
				return Type.isArrayFilled(state.collection[folderId]?.definition?.sourceFolders);
			},
			/** @function recent/folders/getSourceDefinitions */
			getSourceDefinitions: (state: FoldersState, getters) => (
				folderId: number,
			): ImModelFolderDefinition[] => {
				if (!getters.isComposite(folderId))
				{
					return [];
				}

				// the source is known by its code alone, and there is no code -> section table: what the
				// source contributes lives in the definition of the source folder itself
				return [...new Set(state.collection[folderId].definition.sourceFolders)]
					.map((sourceCode: SystemFolderCodeItem) => getters.getByCode(sourceCode))
					// the composition comes already resolved for the owner, but a source becoming
					// available is not pushed at all, so its code can outrun the folder itself
					.filter((sourceFolder: ?ImModelFolder) => sourceFolder !== null)
					.map((sourceFolder: ImModelFolder) => sourceFolder.definition);
			},
			// the list body needs the sections alone: it shows root chats only, the frames say nothing there
			/** @function recent/folders/getSourceSections */
			getSourceSections: (state: FoldersState, getters) => (folderId: number): RecentTypeItem[] => {
				const definitions: ImModelFolderDefinition[] = getters.getSourceDefinitions(folderId);

				return [...new Set(definitions.map((definition) => definition.recentSection))];
			},
			// The muted folders of the person, in the order of the registry.
			/** @function recent/folders/getMutedList */
			getMutedList: (state: FoldersState, getters): ImModelFolder[] => {
				// A service member folder of the composite one is never a decision of the person: they never
				// see its card and have no way to turn its notifications off. Nor is a folder the server
				// refuses a rule - the composite folder itself and the showcases - whatever it still carries.
				return getters.getList.filter((folder: ImModelFolder) => folder.isMuted === true
					&& folder.hiddenBySystem !== true
					&& !UnmutableSystemFolderCodes.includes(folder.code));
			},
			// The chats the muted personal folders of the person list. Gathered once per change of the
			// folders: the question below is asked of every row of a pass over the counters, and a person
			// is allowed twenty folders of fifty chats - walking those lists per row is what this spares.
			/** @function recent/folders/getMutedPersonalFolderChatIds */
			getMutedPersonalFolderChatIds: (state: FoldersState, getters): Set<number> => {
				const chatIds = new Set();
				getters.getMutedList.forEach((folder: ImModelFolder) => {
					if (folder.type !== FolderType.personal)
					{
						return;
					}

					folder.definition?.chats?.forEach((chat: ImModelFolderChat) => chatIds.add(chat.chatId));
				});

				return chatIds;
			},
			// Whether a muted folder of the person holds this chat. The fields of the chat are given, not
			// looked up: the caller holds them, and the model of folders answers about folders alone.
			/** @function recent/folders/isChatMutedByFolder */
			isChatMutedByFolder: (state: FoldersState, getters) => (
				chatId: number,
				parentChatId: ParentChatIdType,
				recentSections: RecentTypeItem[],
			): boolean => {
				const mutedFolders: ImModelFolder[] = getters.getMutedList;
				if (mutedFolders.length === 0)
				{
					return false;
				}

				// a personal folder lists its chats, and every one of those lists is gathered above
				if (getters.getMutedPersonalFolderChatIds.has(chatId))
				{
					return true;
				}

				// a system folder names a section and the level it shows it at, and a person has a handful
				return mutedFolders.some((folder: ImModelFolder) => {
					return folder.type !== FolderType.personal
						&& this.#isChatInSystemFolder(folder, recentSections, parentChatId);
				});
			},
			/** @function recent/folders/getPersonalCount */
			getPersonalCount: (state: FoldersState, getters): number => {
				return getters.getPersonalList.length;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function recent/folders/set */
			set: (store, payload: ImModelFolder[]) => {
				if (!Type.isArray(payload))
				{
					return;
				}

				const preparedList = payload.map((folder) => this.#formatFields(folder));
				store.commit('set', preparedList);
			},
			// The whole registry as the server holds it: a folder missing from the payload is gone there,
			// deleted from another device before its own event reached this one.
			/** @function recent/folders/replace */
			replace: (store, payload: ImModelFolder[]) => {
				if (!Type.isArray(payload))
				{
					return;
				}

				const preparedList = payload.map((folder) => this.#formatFields(folder));
				store.commit('replace', preparedList);
			},
			/** @function recent/folders/add */
			add: (store, payload: ImModelFolder) => {
				store.commit('add', this.#formatFields(payload));
			},
			/** @function recent/folders/update */
			update: (store, payload: ImModelFolder) => {
				const existingItem = store.state.collection[payload.id];
				if (!existingItem)
				{
					return;
				}

				store.commit('update', this.#formatFields(payload));
			},
			/** @function recent/folders/delete */
			delete: (store, payload: { id: number }) => {
				const existingItem = store.state.collection[payload.id];
				if (!existingItem && !store.state.sortedIds.includes(payload.id))
				{
					return;
				}

				store.commit('delete', payload);
			},
			/** @function recent/folders/sort */
			sort: (store, payload: number[]) => {
				if (!Type.isArray(payload))
				{
					return;
				}

				store.commit('sort', payload);
			},
			/** @function recent/folders/addChats */
			addChats: (store, payload: { folderId: number, chats: ImModelFolderChat[] }) => {
				const folder = store.state.collection[payload.folderId];
				if (!folder || folder.type !== FolderType.personal || !Type.isArray(payload.chats))
				{
					return;
				}

				store.commit('addChats', payload);
			},
		};
	}

	/* eslint-disable no-param-reassign */
	getMutations(): MutationTree
	{
		return {
			set: (state: FoldersState, payload: ImModelFolder[]) => {
				payload.forEach((folder) => {
					// the registry comes in the order of the server, and a folder known already keeps its place
					if (!state.sortedIds.includes(folder.id))
					{
						state.sortedIds.push(folder.id);
					}

					state.collection[folder.id] = folder;
				});
			},
			replace: (state: FoldersState, payload: ImModelFolder[]) => {
				state.collection = Object.fromEntries(payload.map((folder) => [folder.id, folder]));
				state.sortedIds = payload.map((folder) => folder.id);
			},
			add: (state: FoldersState, payload: ImModelFolder) => {
				// The server puts a new folder after every other folder of the person (FolderService::create),
				// and the echo of a folder created here is the same folder, not a second place for it. A folder
				// whose place came with an order of the server before the folder itself takes that place.
				if (!state.sortedIds.includes(payload.id))
				{
					state.sortedIds.splice(this.#getNewFolderSlot(state.sortedIds, payload.id), 0, payload.id);
				}

				state.collection[payload.id] = payload;
			},
			update: (state: FoldersState, payload: ImModelFolder) => {
				state.collection[payload.id] = { ...state.collection[payload.id], ...payload };
			},
			delete: (state: FoldersState, payload: { id: number }) => {
				delete state.collection[payload.id];
				state.sortedIds = state.sortedIds.filter((folderId) => folderId !== payload.id);
			},
			// The folders of the new order change places among the slots they take in the current one: the
			// first of them goes to the first of those slots, the second to the second, and every other folder
			// stays where it is. A gesture of the rail hands the visible folders alone, and on the save the
			// server leaves a hidden one where it is as well (FolderSortService::getSortableFolderIds); an
			// order of the server hands every folder over and is taken as a whole. It may name a folder whose news
			// has not come yet: the id keeps the place of that folder until it comes.
			sort: (state: FoldersState, newOrder: number[]) => {
				const hasUnknownFolder = newOrder.some((folderId: number) => !state.sortedIds.includes(folderId));
				if (hasUnknownFolder)
				{
					const restIds = state.sortedIds.filter((folderId: number) => !newOrder.includes(folderId));
					state.sortedIds = [...newOrder, ...restIds];

					return;
				}

				const currentSlots: number[] = this.#getSlots(state.sortedIds, newOrder);

				currentSlots.forEach((slot: number, index: number) => {
					state.sortedIds[slot] = newOrder[index];
				});
			},
			addChats: (state: FoldersState, payload: { folderId: number, chats: ImModelFolderChat[] }) => {
				const folder = state.collection[payload.folderId];
				const existingChatIds = new Set(folder.definition.chats.map((chat) => chat.chatId));
				const newChats = payload.chats.filter((chat) => !existingChatIds.has(chat.chatId));

				folder.definition = {
					...folder.definition,
					chats: [...folder.definition.chats, ...newChats],
				};
			},
		};
	}

	// A system folder holds a section at one level of nesting: the level decides as much as the section,
	// and that is what keeps a chat inside a project out of the root folder of its own section.
	#isChatInSystemFolder(
		folder: ImModelFolder,
		recentSections: RecentTypeItem[],
		parentChatId: ParentChatIdType,
	): boolean
	{
		const { recentSection, parentChatId: folderParentChatId } = folder.definition ?? {};
		if (!recentSection || !recentSections.includes(recentSection))
		{
			return false;
		}

		// a chat naming no parent sits at the root, and so does a folder holding the root chats
		const chatLevel = parentChatId ?? ParentChatScope.topLevel;

		// a folder without a level of its own holds the section at every level
		return !Type.isNumber(folderParentChatId) || folderParentChatId === chatLevel;
	}

	// The slots the folders take in the order, from the first one down.
	#getSlots(order: number[], folderIds: number[]): number[]
	{
		return folderIds
			.map((folderId: number) => order.indexOf(folderId))
			.sort((first: number, second: number) => first - second);
	}

	// Ids grow with every new folder, so a folder with a greater id at the end of the order was created later:
	// its news came first, and the server keeps it after the folder that comes now.
	#getNewFolderSlot(order: number[], folderId: number): number
	{
		let slot = order.length;
		while (slot > 0 && order[slot - 1] > folderId)
		{
			slot--;
		}

		return slot;
	}

	#formatFields(fields: JsonObject): ImModelFolder
	{
		return formatFieldsWithConfig(fields, folderFieldsConfig);
	}
}
