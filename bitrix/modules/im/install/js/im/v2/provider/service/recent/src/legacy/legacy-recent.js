import { Type, type JsonObject } from 'main.core';

import { Core } from 'im.v2.application.core';
import { RestMethod, RecentType } from 'im.v2.const';
import { CopilotManager } from 'im.v2.lib.copilot';
import { LayoutManager } from 'im.v2.lib.layout';
import { Logger } from 'im.v2.lib.logger';
import { MessageService } from 'im.v2.provider.service.message';
import { RecentManager } from 'im.v2.lib.recent';
import { type ImModelRecentItem } from 'im.v2.model';
import { type RawLegacyRecentItem } from 'im.v2.provider.service.types';

import { ActivityCursor } from '../classes/activity-cursor';
import { UnreadFilter } from '../classes/unread-filter';
import { getDeeperCursorDate } from '../helpers/get-deeper-cursor-date';
import { RecentDataExtractor } from './classes/recent-data-extractor';
import { type RecentRestResult } from './types/recent';

export class LegacyRecentService
{
	static instance = null;

	dataIsPreloaded: boolean = false;
	itemsPerPage: number = 50;
	isLoading: boolean = false;
	pagesLoaded: number = 0;
	hasMoreItems: boolean = true;
	#cursorDate: string = '';

	static getInstance(): LegacyRecentService
	{
		if (!this.instance)
		{
			this.instance = new this();
		}

		return this.instance;
	}

	// region public
	loadFirstPage({ ignorePreloadedItems = false } = {}): Promise
	{
		if (this.dataIsPreloaded && !ignorePreloadedItems)
		{
			Logger.warn('Im.RecentList: first page was preloaded');

			return Promise.resolve();
		}
		this.isLoading = true;

		return this.requestItems({ firstPage: true });
	}

	loadNextPage(): Promise
	{
		if (this.isLoading || !this.hasMoreItems)
		{
			return Promise.resolve();
		}

		this.isLoading = true;

		return this.requestItems();
	}

	hasMoreItemsToLoad(): boolean
	{
		return this.hasMoreItems;
	}

	getLastMessageDate(): string
	{
		return this.#cursorDate;
	}

	// The singleton outlives its list: a list entered again starts from its first page, not from the old depth.
	resetCursor(): void
	{
		this.#cursorDate = '';
	}

	getUnreadMode(): boolean
	{
		return false;
	}

	getCollection(): ImModelRecentItem[]
	{
		// the filter is a slice of the same general list, and its pages are seeded there too
		const collection = Core.getStore().getters['recent/getSortedCollection']({ type: RecentType.default });

		// built on every call: the cursor date is not reactive, so each recount has to read it afresh
		const cursor = new ActivityCursor({
			date: this.getLastMessageDate(),
			hasMorePages: this.hasMoreItemsToLoad(),
			pinnedIds: RecentManager.getPinnedIds(collection),
		});

		if (this.getUnreadMode())
		{
			return new UnreadFilter(cursor).getVisibleCollection(collection);
		}

		return cursor.getVisibleCollection(collection);
	}

	setPreloadedData(params)
	{
		Logger.warn('Im.RecentList: setting preloaded data', params);
		const { hasMore } = params;

		this.#handlePaginationField(params);

		if (!hasMore)
		{
			this.hasMoreItems = false;
		}

		this.dataIsPreloaded = true;

		void this.updateModels(params);
	}

	hideChat(dialogId: string): void
	{
		Logger.warn('Im.RecentList: hide chat', dialogId);
		const recentItem = Core.getStore().getters['recent/get'](dialogId);
		if (!recentItem)
		{
			return;
		}

		void Core.getStore().dispatch('recent/hide', { dialogId });

		LayoutManager.getInstance().clearCurrentChat(dialogId);

		Core.getRestClient().callMethod(RestMethod.imRecentHide, { DIALOG_ID: dialogId })
			.catch((result: RestResult) => {
				console.error('Im.RecentList: hide chat error', result.error());
			});
	}
	// endregion public

	async requestItems({ firstPage = false } = {}): Promise
	{
		const store = Core.getStore();
		let loadToken = null;
		try
		{
			loadToken = await store.dispatch('messages/beginRecentGenerationLoad');
			const queryParams = this.getQueryParams(firstPage);
			const result: RestResult = await Core.getRestClient().callMethod(RestMethod.imRecentList, queryParams)
				.catch((errorResult: RestResult) => {
					console.error('Im.RecentList: page request error', errorResult.error());
					throw errorResult;
				});

			this.pagesLoaded++;
			Logger.warn(`Im.RecentList: ${firstPage ? 'First' : this.pagesLoaded} page request result`, result.data());
			const { hasMore } = result.data();
			this.#handlePaginationField(result.data());
			this.hasMoreItems = hasMore;

			return await this.updateModels(result.data(), loadToken);
		}
		finally
		{
			this.isLoading = false;
			await store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	getQueryParams(firstPage: boolean): JsonObject
	{
		return {
			SKIP_OPENLINES: 'Y',
			LIMIT: this.itemsPerPage,
			LAST_MESSAGE_DATE: firstPage ? null : this.getLastMessageDate(),
			GET_ORIGINAL_TEXT: 'Y',
			PARSE_TEXT: 'Y',
			WITH_COUNTERS: 'N',
		};
	}

	saveRecentItems(recentItems: RawLegacyRecentItem[]): Promise
	{
		return Core.getStore().dispatch('recent/setCollection', {
			type: RecentType.default,
			items: recentItems,
		});
	}

	async updateModels(rawData, loadToken?: Object): Promise
	{
		const extractor = new RecentDataExtractor({ rawData, ...this.getExtractorOptions() });
		const extractedItems = extractor.getItems();
		const {
			users,
			chats,
			messages,
			files,
			recentItems,
			copilot,
			messagesAutoDeleteConfigs,
			stickerMessages,
		} = extractedItems;
		Logger.warn('LegacyRecentService: prepared data for models', extractedItems);

		const usersPromise = Core.getStore().dispatch('users/set', users);
		const dialoguesPromise = Core.getStore().dispatch('chats/set', chats);
		const autoDeletePromise = Core.getStore().dispatch('chats/autoDelete/set', messagesAutoDeleteConfigs);
		const messagesPromise = Promise.all(messages.map((message) => {
			const current = Core.getStore().getters['messages/getById'](message.id);
			const preservePreload = !loadToken && current && (current.componentParams?.aiAssistantRecentState
				|| current.componentParams?.copilotProcess || current.copilotSimpleReasoningPlan);
			if (preservePreload)
			{
				return Promise.resolve();
			}

			return Core.getStore().dispatch('messages/applyRecentGenerationSnapshot', {
				message, block: message.block, source: 'rest', loadToken, addToChatCollection: false,
			});
		}));
		const filesPromise = Core.getStore().dispatch('files/set', files);
		const recentPromise = messagesPromise.then(async () => {
			const items = await Core.getStore().dispatch('recent/mergeGenerationLoadSnapshot', {
				items: recentItems, loadToken,
			});

			return this.saveRecentItems(items);
		});
		const stickersPromise = Core.getStore().dispatch('stickers/messages/set', stickerMessages);
		const copilotManager = new CopilotManager();
		const copilotPromise = copilotManager.handleRecentListResponse(copilot);

		await Promise.all([
			usersPromise,
			dialoguesPromise,
			messagesPromise,
			filesPromise,
			recentPromise,
			copilotPromise,
			autoDeletePromise,
			stickersPromise,
		]);
		void MessageService.getPreviewLoader().ensure(messages.map((message) => message.id));
	}

	// Every page and the preloaded one pass here. The depth the list has been given only grows: the first page
	// is read again on each opening of the messenger slider, at midnight and on a wake of the desktop, and
	// taking its bound would cut the list back to one page.
	#handlePaginationField(restResult: RecentRestResult)
	{
		this.#cursorDate = getDeeperCursorDate(this.#cursorDate, this.#getPageCursorDate(restResult.items));
	}

	// The server cuts the page by DATE_LAST_ACTIVITY whatever the REST filter is named, as for BaseRecentService:
	// the cursor of a page is its oldest activity date.
	#getPageCursorDate(items: RawLegacyRecentItem[]): string
	{
		const activityDates = items
			.filter((item: RawLegacyRecentItem) => !this.#isPinnedItem(item))
			.map((item: RawLegacyRecentItem) => this.#getDateLastActivity(item))
			.filter((dateLastActivity: ?string) => Type.isStringFilled(dateLastActivity));

		// dates in atom format sort lexically, so the first one is the oldest
		return activityDates.sort()[0] ?? '';
	}

	// Rows of im.recent.list and of the preloaded list come with their keys in lower case.
	#getDateLastActivity(item: RawLegacyRecentItem): ?string
	{
		return item.date_last_activity;
	}

	#isPinnedItem(item: RawLegacyRecentItem): boolean
	{
		return item.pinned === true;
	}

	getExtractorOptions(): { withBirthdays?: boolean }
	{
		return {};
	}
}
