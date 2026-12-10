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
};

export class FoldersModel extends BuilderModel
{
	getState(): FoldersState
	{
		return {
			collection: {},
		};
	}

	getGetters(): GetterTree
	{
		return {
			// The whole registry in the order of the server. Outside the model the list is asked about
			// something in particular - the getters below answer those questions.
			/** @function recent/folders/getList */
			getList: (state: FoldersState): ImModelFolder[] => {
				return Object.values(state.collection)
					.sort((a, b) => (a.sort - b.sort) || (a.id - b.id));
			},
			// Two things keep a folder away from the rail, the folder list and the initial layout, and the
			// rule adding them up lives here alone. Service member folders of the composite "all" folder
			// stay in the collection for the composition resolver, and the server marks them hiddenBySystem;
			// a folder of their own the person hides themselves, and that decision comes back as hiddenByUser.
			// A folder carrying neither field (a snapshot of an older server) stays visible.
			/** @function recent/folders/getVisibleList */
			getVisibleList: (state: FoldersState, getters): ImModelFolder[] => {
				return getters.getList.filter((folder: ImModelFolder) => {
					return !folder.hiddenBySystem && !folder.hiddenByUser;
				});
			},
			// The other side of the same rule: the folders the person hid themselves, in the order of the
			// server, as the hidden section of the folder list screen shows them. A service section belongs
			// to neither list - it was never theirs to hide and never theirs to bring back.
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
				if (!existingItem)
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

				const orderedIds = payload.filter((folderId) => store.state.collection[folderId]);

				store.commit('sort', orderedIds);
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
					state.collection[folder.id] = folder;
				});
			},
			replace: (state: FoldersState, payload: ImModelFolder[]) => {
				state.collection = Object.fromEntries(payload.map((folder) => [folder.id, folder]));
			},
			add: (state: FoldersState, payload: ImModelFolder) => {
				state.collection[payload.id] = payload;
			},
			update: (state: FoldersState, payload: ImModelFolder) => {
				state.collection[payload.id] = { ...state.collection[payload.id], ...payload };
			},
			delete: (state: FoldersState, payload: { id: number }) => {
				delete state.collection[payload.id];
			},
			sort: (state: FoldersState, payload: number[]) => {
				payload.forEach((folderId, index) => {
					state.collection[folderId].sort = index;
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

	#formatFields(fields: JsonObject): ImModelFolder
	{
		return formatFieldsWithConfig(fields, folderFieldsConfig);
	}
}
