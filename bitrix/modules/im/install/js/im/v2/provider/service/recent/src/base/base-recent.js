import { Type } from 'main.core';

import { Core } from 'im.v2.application.core';
import {
	ChatType, RecentType, RestMethod, type RecentTypeItem, ParentChatScope, type ParentChatIdType,
} from 'im.v2.const';
import { ChatManager } from 'im.v2.lib.chat';
import { CopilotManager } from 'im.v2.lib.copilot';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { RecentManager } from 'im.v2.lib.recent';
import { runAction } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';
import { MessageService } from 'im.v2.provider.service.message';
import { type ImModelRecentItem } from 'im.v2.model';
import {
	type RawChat,
	type RawMessage,
	type RawRecentItem,
	type RawStickerMessage,
} from 'im.v2.provider.service.types';

import { ActivityCursor } from '../classes/activity-cursor';
import { UnreadFilter } from '../classes/unread-filter';
import { getDeeperCursorDate } from '../helpers/get-deeper-cursor-date';
import {
	type BaseRecentQueryParams,
	type BaseRecentFilterParams,
	type BaseRecentServiceParams,
	type RecentRestResult,
	type RecentFirstPageRestResult,
} from './types/base-recent-types';

type CopilotTitleSnapshot = {
	title?: string,
	titleIsCustom?: boolean,
	titleIsDefault?: boolean,
	canApplyAutomaticTitle: boolean,
	hasTitleTransition?: boolean,
};

export class BaseRecentService
{
	#unreadMode: boolean = false;
	#parentChatId: ParentChatIdType = 0;
	#folderId: ?number = null;
	#itemsPerPage: number = 50;
	#isLoading: boolean = false;
	#pagesLoaded: number = 0;
	#hasMoreItemsToLoad: boolean = true;
	#cursorDate: string = '';

	constructor(params: BaseRecentServiceParams = {})
	{
		const { unreadMode = false, parentChatId = ParentChatScope.topLevel, folderId = null } = params;

		this.#unreadMode = unreadMode;
		this.#parentChatId = parentChatId;
		this.#folderId = folderId;
	}

	loadFirstPage(): Promise
	{
		this.#isLoading = true;

		return this.#requestItems({ firstPage: true });
	}

	loadNextPage(): Promise
	{
		if (this.#isLoading || !this.#hasMoreItemsToLoad)
		{
			return Promise.resolve();
		}

		this.#isLoading = true;

		return this.#requestItems();
	}

	hasMoreItemsToLoad(): boolean
	{
		return this.#hasMoreItemsToLoad;
	}

	getItemsPerPage(): number
	{
		return this.#itemsPerPage;
	}

	getRestMethodName(firstPage: boolean): string
	{
		if (firstPage)
		{
			return RestMethod.imV2RecentLoad;
		}

		return RestMethod.imV2RecentTail;
	}

	getRecentType(): RecentTypeItem
	{
		return RecentType.default;
	}

	getUnreadMode(): boolean
	{
		return this.#unreadMode;
	}

	getParentChatId(): ?number
	{
		return this.#parentChatId;
	}

	// A service loading a folder tells its folder here: pins of a folder are kept per folder, so the
	// whole pin write rule below is decided by this answer and never by a subclass check.
	getFolderId(): ?number
	{
		return this.#folderId;
	}

	// The pinned flag of a row is the pin state of the general lists. A folder has a pin set of its
	// own, so its tail must leave that flag to the server; the composite "All" folder is the one
	// exception and declares itself by overriding this.
	// The fork holds only while the portal keeps pins per folder. Without that mode the server fans a
	// copy of the pin out to every eligible folder, no reader asks a folder set at all, and the flag of
	// the row is the single fact that holds true in a live session - a row first seen through a folder
	// tab would otherwise reach the model unpinned.
	writesGlobalPinnedFlag(): boolean
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isFolderScopedPinsAvailable))
		{
			return true;
		}

		return this.getFolderId() === null;
	}

	// The filter is a slice of the same general list, so its pages are seeded there too.
	saveRecentItems(restResult: RecentRestResult): Promise
	{
		const { recentItems } = restResult;

		return Core.getStore().dispatch('recent/setCollection', {
			type: this.getRecentType(),
			items: recentItems,
			parentChatId: this.#getCollectionParentChatId(),
		});
	}

	getCollection(): ImModelRecentItem[]
	{
		const collection = this.getSectionCollection();
		// built on every call: the cursor date is not reactive, so each recount has to read it afresh
		const cursor = new ActivityCursor({
			date: this.getLastMessageDate(),
			hasMorePages: this.hasMoreItemsToLoad(),
			pinnedIds: RecentManager.getPinnedIds(collection, this.getFolderId()),
		});

		if (this.getUnreadMode())
		{
			return new UnreadFilter(cursor).getVisibleCollection(collection);
		}

		return cursor.getVisibleCollection(collection);
	}

	// The rows of the section before the depth of the list cuts them.
	getSectionCollection(): ImModelRecentItem[]
	{
		return Core.getStore().getters['recent/getSortedCollection']({
			type: this.getRecentType(),
			parentChatId: this.#getCollectionParentChatId(),
		});
	}

	getQueryParams(firstPage: boolean = false): BaseRecentQueryParams
	{
		return {
			limit: this.getItemsPerPage(),
			filter: this.getRequestFilter(firstPage),
		};
	}

	getRequestFilter(firstPage: boolean = false): BaseRecentFilterParams
	{
		return {
			lastMessageDate: firstPage ? null : this.getLastMessageDate(),
			recentSection: this.getRecentType(),
			parentId: this.getParentChatId(),
			unread: this.getUnreadMode(),
		};
	}

	getLastMessageDate(): string
	{
		return this.#cursorDate;
	}

	// The depth the list has been given only grows: a first page read again must not cut the list back to one page.
	handlePaginationField(result: RecentRestResult)
	{
		this.#cursorDate = getDeeperCursorDate(this.#cursorDate, this.#getPageCursorDate(result));
	}

	onAfterRequest(firstPage: boolean)
	{
		// The base class does nothing here
	}

	async #requestItems({ firstPage = false } = {}): Promise
	{
		const store = Core.getStore();
		const copilotChats = store.state?.copilot?.chats.collection;
		const titleSnapshots: Map<string, CopilotTitleSnapshot> = new Map();
		let unsubscribe = () => {};

		if (copilotChats)
		{
			Object.entries(copilotChats).forEach(([dialogId, chat]) => {
				titleSnapshots.set(dialogId, {
					title: store.getters['chats/get'](dialogId)?.name,
					titleIsCustom: chat.titleIsCustom,
					titleIsDefault: chat.titleIsDefault,
					canApplyAutomaticTitle: store.getters['copilot/chats/canApplyDefaultTitle'](dialogId),
				});
			});
			unsubscribe = store.subscribe(({ type, payload }) => {
				if (!['copilot/chats/update', 'copilot/chats/add'].includes(type) || !payload?.dialogId)
				{
					return;
				}

				const snapshot = titleSnapshots.get(payload.dialogId) ?? { canApplyAutomaticTitle: true };
				if (Type.isString(payload.confirmedTitle) && (!payload.titleIsAutomatic || snapshot.canApplyAutomaticTitle))
				{
					snapshot.hasTitleTransition = true;
				}
				snapshot.canApplyAutomaticTitle = store.getters['copilot/chats/canApplyDefaultTitle'](payload.dialogId);
				titleSnapshots.set(payload.dialogId, snapshot);
			});
		}
		let loadToken = null;
		try
		{
			loadToken = await store.dispatch('messages/beginRecentGenerationLoad');
			const queryParams = {
				data: this.getQueryParams(firstPage),
			};

			const result: RecentRestResult = await runAction(this.getRestMethodName(firstPage), queryParams)
				.catch(([error]) => {
					console.error('BaseRecentList: page request error', error);
					throw error;
				});

			this.#pagesLoaded++;
			Logger.warn(`BaseRecentList: ${firstPage ? 'First' : this.#pagesLoaded} page request result`, result);
			const { hasNextPage } = result;
			this.handlePaginationField(result);
			this.#hasMoreItemsToLoad = hasNextPage;

			this.onAfterRequest(firstPage);

			if (firstPage)
			{
				// What only the first page brings - the pin set of a folder and the info of a project - is
				// written here and not from a method a subclass may override: an override that skips super,
				// or a tab left without an override, would lose it.
				const folderId = this.getFolderId();
				if (folderId !== null)
				{
					this.#storeFolderPins(result, folderId);
				}

				await this.#storeCollabInfo(result);
			}

			return await this.#updateModels(result, loadToken, titleSnapshots);
		}
		finally
		{
			unsubscribe();
			this.#isLoading = false;
			await store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	async #updateModels(
		restResult: RecentRestResult,
		loadToken: Object,
		titleSnapshots: Map<string, CopilotTitleSnapshot>,
	): Promise
	{
		const { users, chats, messages, files, recentItems, messagesAutoDeleteConfigs, copilot } = restResult;
		const store = Core.getStore();
		const preliminaryTitlesToKeep: Set<string> = new Set();
		const chatsWithCounters = this.#getChatsWithCounters(chats, recentItems).map((chat) => {
			const snapshot = titleSnapshots.get(chat.dialogId);
			if (chat.type !== ChatType.copilot || !snapshot)
			{
				return chat;
			}

			const current = store.state.copilot?.chats.collection[chat.dialogId];
			const title = store.getters['chats/get'](chat.dialogId)?.name;
			const titleChangedDuringLoad = snapshot.hasTitleTransition
				|| current?.titleIsCustom !== snapshot.titleIsCustom
				|| current?.titleIsDefault !== snapshot.titleIsDefault
				|| title !== snapshot.title;
			const keepPreliminaryTitle = current?.titleIsCustom && current.titleIsDefault
				&& titleChangedDuringLoad && chat.name === snapshot.title;
			if (keepPreliminaryTitle)
			{
				preliminaryTitlesToKeep.add(chat.dialogId);
			}

			if (current?.titleIsCustom && (!current.titleIsDefault || keepPreliminaryTitle)
				&& titleChangedDuringLoad
				&& Type.isString(title))
			{
				return { ...chat, name: title };
			}

			return chat;
		});

		// private chats objects are empty, so we should handle chats before users to not overwrite real info
		const chatsPromise = Core.getStore().dispatch('chats/set', chatsWithCounters);
		const usersPromise = (new UserManager()).setUsersToModel(users);
		const autoDeletePromise = Core.getStore().dispatch('chats/autoDelete/set', messagesAutoDeleteConfigs);
		const messagesPromise = Promise.all(messages.map((message) => Core.getStore().dispatch(
			'messages/applyRecentGenerationSnapshot',
			{ message, block: message.block, source: 'rest', loadToken, addToChatCollection: false },
		)));
		const filesPromise = Core.getStore().dispatch('files/set', files);
		const recentPromise = messagesPromise.then(async () => {
			const items = await Core.getStore().dispatch('recent/mergeGenerationLoadSnapshot', {
				items: recentItems, loadToken,
			});

			return this.saveRecentItems(this.#clearGlobalPinnedFlag({ ...restResult, recentItems: items }));
		});
		// sticker messages have no text, recent preview detects them through the stickers model
		const stickerMessages = this.#getStickerMessages(messages);
		const stickersPromise = Core.getStore().dispatch('stickers/messages/set', stickerMessages);

		const copilotManager = new CopilotManager();
		const copilotData = preliminaryTitlesToKeep.size > 0 && copilot?.chats
			? {
				...copilot,
				chats: copilot.chats.map((chat) => (
					preliminaryTitlesToKeep.has(chat.dialogId)
						? { ...chat, titleIsCustom: true, titleIsDefault: true }
						: chat
				)),
			}
			: copilot;
		const copilotPromise = copilotManager.handleRecentListResponse(copilotData);

		await Promise.all([
			usersPromise,
			chatsPromise,
			messagesPromise,
			filesPromise,
			recentPromise,
			autoDeletePromise,
			copilotPromise,
			stickersPromise,
		]);
		void MessageService.getPreviewLoader().ensure(messages.map((message) => message.id));
	}

	// Written from the first page alone: the server collects the pin block of the folder there and
	// nowhere else, so a tail page would leave the set with its own rows only. Which of the two write
	// operations applies is decided by how much of the folder the reader saw - a plain read is served the
	// block whole and replaces the set, a read under the unread filter sees a slice of it and may only add.
	#storeFolderPins(restResult: RecentFirstPageRestResult, folderId: number)
	{
		const { recentItems } = restResult;
		const dialogIds = recentItems
			.filter((recentItem: RawRecentItem) => recentItem.pinned === true)
			.map((recentItem: RawRecentItem) => String(recentItem.dialogId));

		const mutation = this.getUnreadMode() ? 'recent/pinned/addFolderPins' : 'recent/pinned/setFolderPins';

		Core.getStore().commit(mutation, { folderId, dialogIds });
	}

	#storeCollabInfo(restResult: RecentFirstPageRestResult): Promise
	{
		const collabInfo = restResult.sectionMeta?.collabInfo;
		if (!collabInfo)
		{
			return Promise.resolve();
		}

		return Core.getStore().dispatch('chats/collabs/set', {
			chatId: this.getParentChatId(),
			collabInfo,
		});
	}

	// The row still reaches the model whole - only the pinned flag is taken out of it, and only for a
	// branch that does not write it. The field is dropped rather than set to false: the formatter of
	// the model skips an absent field and keeps whatever the row already holds.
	// The pagination cursor is not affected - it reads the pinned flag from the untouched response.
	#clearGlobalPinnedFlag(restResult: RecentRestResult): RecentRestResult
	{
		if (this.writesGlobalPinnedFlag())
		{
			return restResult;
		}

		const recentItems = restResult.recentItems.map((recentItem: RawRecentItem) => {
			const itemWithoutPin = { ...recentItem };
			delete itemWithoutPin.pinned;

			return itemWithoutPin;
		});

		return { ...restResult, recentItems };
	}

	#getStickerMessages(messages: RawMessage[]): RawStickerMessage[]
	{
		const stickerMessages = [];
		if (!messages)
		{
			return stickerMessages;
		}

		messages.forEach((message: RawMessage) => {
			const stickerParams = message.params?.STICKER_PARAMS;
			if (!Type.isPlainObject(stickerParams))
			{
				return;
			}

			stickerMessages.push({
				messageId: message.id,
				...stickerParams,
			});
		});

		return stickerMessages;
	}

	#getChatsWithCounters(chats: RawChat[], recentItems: RawRecentItem[]): RawChat[]
	{
		const chatMap = {};
		chats.forEach((chat) => {
			chatMap[chat.id] = chat;
		});
		recentItems.forEach((recentItem) => {
			const { counter, chatId } = recentItem;
			if (counter === 0)
			{
				return;
			}

			chatMap[chatId] = { ...chatMap[chatId], counter };
		});

		return Object.values(chatMap);
	}

	#getPageCursorDate(restResult: RecentRestResult): string
	{
		const { recentItems, sectionMeta } = restResult;
		const fixedChatIds = sectionMeta ? sectionMeta.fixedChatIds : [];

		// The REST filter field is named lastMessageDate, but the server matches it against
		// DATE_LAST_ACTIVITY - the field it sorts and cuts the page by. So the cursor is the oldest
		// activity date of the page, not the date of any message.
		let pageCursorDate = '';
		recentItems.forEach((recentItem: RawRecentItem) => {
			const isPinnedItem = recentItem.pinned === true;
			const isFixedItem = fixedChatIds.includes(recentItem.chatId);
			if (isPinnedItem || isFixedItem)
			{
				return;
			}

			const { dateLastActivity } = recentItem;
			if (!dateLastActivity)
			{
				return;
			}

			// comparing strings in atom format works correctly because the format is lexically sortable
			if (pageCursorDate === '' || dateLastActivity < pageCursorDate)
			{
				pageCursorDate = dateLastActivity;
			}
		});

		return pageCursorDate;
	}

	// The model keeps each list under its parent chat. A list of every level has no parent chat of its own,
	// so the model keeps it at the top level.
	#getCollectionParentChatId(): number
	{
		return ChatManager.prepareParentChatId(this.getParentChatId());
	}
}
