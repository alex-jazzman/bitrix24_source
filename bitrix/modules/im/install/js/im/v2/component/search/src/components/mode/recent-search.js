import { Runtime, type JsonObject } from 'main.core';
import { type BaseEvent } from 'main.core.events';

import { RecentType, type LayoutType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { sortByDate, mergeSearchItems } from 'im.v2.lib.search';
import { SearchService } from 'im.v2.provider.service.search';

import { SearchContextMenu } from '../../classes/search-context-menu';
import { SEARCH_DEBOUNCE_MS } from '../../const/const';
import { RecentSearchView } from './recent-search-view';
import { getMinTokenSize } from '../../helpers/get-min-token-size';

// @vue/component
export const RecentSearch = {
	name: 'RecentSearch',
	components: { RecentSearchView },
	props: {
		query: {
			type: String,
			default: '',
		},
		searchMode: {
			type: Boolean,
			required: true,
		},
		showUsersCarousel: {
			type: Boolean,
			default: true,
		},
		withKeyboardNavigation: {
			type: Boolean,
			default: false,
		},
		searchAreaId: {
			type: String,
			default: null,
		},
		recentSectionType: {
			type: String || null,
			default: RecentType.default,
		},
		parentChatId: {
			type: Number || null,
			default: 0,
		},
		folderId: {
			type: Number,
			default: null,
		},
		additionalSearchParams: {
			type: Object,
			default: () => ({}),
		},
		// Optional display parameters of the composite results: the wrapper carries them down to the view
		// as they are, with no logic of its own.
		visibleItemsLimit: {
			type: Number,
			default: null,
		},
		withOwnScroll: {
			type: Boolean,
			default: true,
		},
		withOwnEmptyState: {
			type: Boolean,
			default: true,
		},
		withOwnListbox: {
			type: Boolean,
			default: true,
		},
		withOwnNavigation: {
			type: Boolean,
			default: true,
		},
		activeNavIndex: {
			type: Number,
			default: null,
		},
		isCursorVisible: {
			type: Boolean,
			default: false,
		},
		navIndexBase: {
			type: Number,
			default: 0,
		},
		groupTitleId: {
			type: String,
			default: null,
		},
	},
	emits: [
		'loading',
		'openItem',
		'closeSearch',
		'resultCount',
		'activeNavIndexChanged',
		'navigationOrder',
	],
	data(): JsonObject
	{
		return {
			isRecentLoading: false,
			isServerLoading: false,
			searchResult: [],
			recentItems: [],
			currentServerQueries: 0,
		};
	},
	computed: {
		layoutName(): LayoutType
		{
			return this.$store.getters['application/getLayout'].name;
		},
		preparedQuery(): string
		{
			return this.query.trim().toLowerCase();
		},
	},
	watch: {
		preparedQuery(newQuery: string)
		{
			if (newQuery.length === 0)
			{
				this.isServerLoading = false;
				this.cleanSearchResult();

				return;
			}

			this.startSearch(newQuery);
		},
		isServerLoading(newValue: boolean)
		{
			this.$emit('loading', newValue);
		},
		searchMode(newValue: boolean)
		{
			if (!newValue)
			{
				this.searchService.clearSessionResult();
				void this.loadLatestSearchResults();
			}
		},
	},
	created()
	{
		const searchParams = {
			searchRecentSection: this.recentSectionType,
			parentId: this.parentChatId,
			...this.additionalSearchParams,
		};

		this.searchService = new SearchService(searchParams);
		this.runServerSearch = Runtime.debounce(this.searchOnServer, SEARCH_DEBOUNCE_MS, this);
		this.initContextMenu();

		void this.loadLatestSearchResults();
	},
	beforeUnmount()
	{
		this.runServerSearch = null;
		this.searchService = null;
		this.contextMenuManager = null;
	},
	methods: {
		async loadLatestSearchResults()
		{
			this.isRecentLoading = true;
			this.recentItems = await this.searchService.loadLatestResults();
			this.isRecentLoading = false;
		},
		startSearch(query: string)
		{
			// A new query starts with "not decided yet": a count left from the previous one must never pass
			// for an answer to this one.
			this.$emit('resultCount', null);

			const result = this.searchService.searchLocal(query);
			const isUserTyping = query !== this.preparedQuery;
			if (isUserTyping)
			{
				return;
			}

			this.searchResult = sortByDate(result);
			if (query.length >= getMinTokenSize())
			{
				this.isServerLoading = true;
				this.runServerSearch(query);
			}
			else
			{
				// No answer will ever arrive below the threshold, so the local step is the whole output of
				// the query. Above it the count waits for the answer: a local zero would take the block off
				// the screen for the time of the debounce and the request.
				this.$emit('resultCount', this.searchResult.length);
			}

			this.sendSearchResultAnalytics();
			Analytics.getInstance().recentSearch.onStart(this.layoutName, this.parentChatId);
		},
		cleanSearchResult()
		{
			this.searchResult = [];
			this.searchService.clearSessionResult();
		},
		async searchOnServer(query: string)
		{
			this.currentServerQueries++;

			const serverResult = await this.searchService.search(query);
			const isUserTyping = query !== this.preparedQuery;
			if (isUserTyping)
			{
				this.stopLoader();

				return;
			}

			const mergedItems = mergeSearchItems(this.searchResult, serverResult);
			this.searchResult = sortByDate(mergedItems);
			this.$emit('resultCount', this.searchResult.length);

			this.stopLoader();
		},
		sendSearchResultAnalytics()
		{
			if (this.searchResult.length === 0)
			{
				Analytics.getInstance().recentSearch.onShowNotFoundResult(this.layoutName, this.parentChatId);

				return;
			}

			Analytics.getInstance().recentSearch.onShowSuccessResult(this.layoutName, this.parentChatId);
		},
		stopLoader()
		{
			this.currentServerQueries--;
			if (this.currentServerQueries > 0)
			{
				return;
			}

			this.isServerLoading = false;
		},
		initContextMenu()
		{
			this.contextMenuManager = new SearchContextMenu({ emitter: this.getEmitter() });
			this.contextMenuManager.subscribe(SearchContextMenu.events.openItem, (event: BaseEvent) => {
				this.$emit('openItem', event.getData());
			});
		},
		onOpenContextMenu(event: { dialogId: string, target: HTMLElement })
		{
			this.contextMenuManager.openMenu({ dialogId: event.dialogId, folderId: this.folderId }, event.target);
		},
		// Public: the layer of the composite results calls it through a ref. Once the layer owns the scroll
		// (`withOwnScroll: false`), the own scroll handler of the view never fires, and the menu of a row
		// would hang over the moving list.
		closeContextMenu()
		{
			// Asked for on every event of that scroll, so a menu nobody opened is left alone: `destroy()`
			// announces a close to everyone subscribed even when there is nothing to close.
			if (!this.contextMenuManager?.menuInstance)
			{
				return;
			}

			this.contextMenuManager.destroy();
		},
		// Public: the layer of the composite results owns the cursor there, so the row of this block is
		// opened by its Enter. The whole keyboard branch of the opening lives in the view (TPL-05).
		openItemByNavIndex(navIndex: number, keyboardEvent: KeyboardEvent)
		{
			this.$refs.view?.openItemByNavIndex(navIndex, keyboardEvent);
		},
		onClickItem(event: { dialogId: string })
		{
			this.searchService.saveItemToRecentSearch(event.dialogId);
		},
		onOpenItem(event: { dialogId: string })
		{
			this.$emit('openItem', event);
		},
		onCloseSearch()
		{
			this.$emit('closeSearch');
		},
		onActiveNavIndexChanged(navIndex: ?number)
		{
			this.$emit('activeNavIndexChanged', navIndex);
		},
		getEmitter()
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	template: `
		<RecentSearchView
			ref="view"
			:searchMode="searchMode"
			:searchResult="searchResult"
			:recentItems="recentItems"
			:isRecentLoading="isRecentLoading"
			:query="query"
			:showUsersCarousel="showUsersCarousel"
			:withKeyboardNavigation="withKeyboardNavigation"
			:searchAreaId="searchAreaId"
			:parentChatId="parentChatId"
			:visibleItemsLimit="visibleItemsLimit"
			:withOwnScroll="withOwnScroll"
			:withOwnEmptyState="withOwnEmptyState"
			:withOwnListbox="withOwnListbox"
			:withOwnNavigation="withOwnNavigation"
			:activeNavIndex="activeNavIndex"
			:isCursorVisible="isCursorVisible"
			:navIndexBase="navIndexBase"
			:groupTitleId="groupTitleId"
			@clickItem="onClickItem"
			@openItem="onOpenItem"
			@closeSearch="onCloseSearch"
			@openContextMenu="onOpenContextMenu"
			@closeContextMenu="closeContextMenu"
			@activeNavIndexChanged="onActiveNavIndexChanged"
			@navigationOrder="$emit('navigationOrder', $event)"
		/>
	`,
};
