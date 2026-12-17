/**
 * @module im/messenger/lib/chat-search/src/selector
 */
jn.define('im/messenger/lib/chat-search/src/selector', (require, exports, module) => {
	const { Type } = require('type');
	const { PopupMenu, PopupMenuPosition } = require('ui-system/popups/popup-menu');
	const { EventType, ChatSearchSelectorSection } = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { RecentSearchUiConverter } = require('im/messenger/lib/converter/ui/recent-search');
	const { Logger } = require('im/messenger/lib/logger');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { formatDateByDialogId } = require('im/messenger/lib/chat-search/src/helper/search-date-formatter');
	const { getQueryLength } = require('im/messenger/lib/chat-search/src/helper/get-query-length');
	const { MessageSearchItem } = require('im/messenger/lib/chat-search/src/message-search-item');
	const { MessageOpenHandler } = require('im/messenger/lib/chat-search/src/message-open-handler');
	const {
		MESSAGE_SEARCH_MIN_SIZE,
	} = require('im/messenger/lib/chat-search/src/strategy/server/message-server-search-strategy');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');

	const MESSAGE_SEARCH_FEATURE_NAME = 'messageSearchAvailable';

	const MessageServiceItemId = Object.freeze({
		loading: 'service/messages-loading',
		loadMore: 'service/messages-load-more',
		error: 'service/messages-error',
		errorDescription: 'service/messages-error-description',
		errorRetry: 'service/messages-error-retry',
		spacer: 'service/messages-spacer',
	});

	const MESSAGE_SERVICE_ITEM_IDS = new Set(Object.values(MessageServiceItemId));

	const EmptyItemId = Object.freeze({
		title: 'empty',
		description: 'empty/description',
	});

	// Key order is the order of the sort menu: date is the default and the first item.
	const MessageSearchSortValue = Object.freeze({
		date: 'date',
		relevance: 'relevance',
	});

	const MessageSortPhraseCode = Object.freeze({
		[MessageSearchSortValue.relevance]: 'IMMOBILE_SEARCH_MESSAGES_SORT_RELEVANCE',
		[MessageSearchSortValue.date]: 'IMMOBILE_SEARCH_MESSAGES_SORT_DATE',
	});

	const MESSAGE_SORT_MENU_SECTION = 'message-sort';

	/**
	 * The platforms name the same event of the section header button differently: iOS sends it
	 * with the `on` prefix, Android without it. The app speaks one of the two, so exactly
	 * one name is subscribed — a subscription to both opens the menu twice wherever both arrive.
	 *
	 * @return {string}
	 */
	const getSearchSectionButtonEvent = () => (
		Application.getPlatform() === 'ios'
			? EventType.recent.searchSectionButtonClickIos
			: EventType.recent.searchSectionButtonClick
	);

	const CHATS_COLLAPSED_SIZE = 3;

	const CHAT_SEARCH_SELECTOR_DEFAULT_SECTIONS = {
		[ChatSearchSelectorSection.carousel]: {
			id: ChatSearchSelectorSection.carousel,
			title: Loc.getMessage('IMMOBILE_SEARCH_EXPERIMENTAL_RECENT_USERS_SECTION').toUpperCase(),
			backgroundColor: '#f6f7f8',
		},
		[ChatSearchSelectorSection.recent]: {
			id: ChatSearchSelectorSection.recent,
			backgroundColor: '#f6f7f8',
			title: Loc.getMessage('IMMOBILE_SEARCH_EXPERIMENTAL_RECENT_SECTION').toUpperCase(),
		},
		[ChatSearchSelectorSection.common]: {
			id: ChatSearchSelectorSection.common,
		},
		[ChatSearchSelectorSection.messages]: {
			id: ChatSearchSelectorSection.messages,
			title: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_SECTION').toUpperCase(),
		},
	};

	class ChatSearchSelector
	{
		/**
		 *
		 * @param {JNBaseList} ui
		 * @param {object} params
		 * @param {ChatSearchProvider} params.provider - pre-built provider with strategies wired in
		 * @param {Array<string>} [params.sections]
		 * @param {boolean} [params.withMessageSection] - this configuration asked for the messages section
		 */
		constructor(ui, params = {})
		{
			this.store = serviceLocator.get('core').getStore();
			this.ui = ui;
			this.isOpen = false;
			this.sections = {};

			this.enabledSections = params.sections;

			/**
			 * @protected
			 * @type {ChatSearchProvider}
			 */
			this.provider = params.provider;

			/** @type {Array<string>} */
			this.recentItems = [];

			/** @type {Array<string>} */
			this.searchItems = [];

			/** @type {RecentCarouselItem | object} */
			this.selectedItem = null;

			this.isSearchStarted = false;

			this.isRecentLoading = false;

			this.showSearchItem = false;

			this.processedQuery = '';

			/** @type {string} */
			this.lastTypedText = '';

			this.withMessageSection = params.withMessageSection === true;

			this.isMessageSearchAvailable = Feature.isMessageSearchAvailable;

			/** @type {MessageSearchState | null} */
			this.messageState = null;

			/** @type {ChatSearchRestoreSnapshot | null} */
			this.restoreSnapshot = null;

			/** @type {PopupMenu | null} */
			this.sortMenu = null;

			this.isChatsExpanded = false;

			/** @type {string} */
			this.searchSectionButtonEvent = getSearchSectionButtonEvent();

			this.onScopeSelectedHandler = this.onScopeSelected.bind(this);
			this.onUserTypeTextHandler = this.onUserTypeText.bind(this);
			this.onSearchItemSelectedHandler = this.onSearchItemSelected.bind(this);
			this.searchSectionButtonClickHandler = this.searchSectionButtonClick.bind(this);
			this.onImFeaturesUpdatedHandler = this.onImFeaturesUpdated.bind(this);

			this.#wireProviderCallbacks();
			this.subscribeEvents();
			this.setSections();
		}

		/**
		 * @private
		 */
		#wireProviderCallbacks()
		{
			this.provider.setCallbacks({
				loadLatestSearchProcessed: () => {
					Logger.log('ChatSearchSelector.loadLatestSearchProcessed');
					this.isRecentLoading = true;
				},
				loadLatestSearchComplete: (recentIds) => {
					Logger.log('ChatSearchSelector.loadLatestSearchComplete', recentIds);
					this.isRecentLoading = false;
					this.recentItems = recentIds;
					this.drawRecent(this.recentItems);
				},
				loadSearchProcessed: (localSearchIds, isStartServerSearch) => {
					Logger.log('ChatSearchSelector.loadSearchProcessed', localSearchIds, isStartServerSearch);
					this.showSearchItem = isStartServerSearch;

					this.searchItems = localSearchIds;
					this.renderSearchResults();

					if (isStartServerSearch)
					{
						return;
					}

					AnalyticsService.getInstance().sendSearchResult(Type.isArrayFilled(localSearchIds));
				},
				loadSearchComplete: (searchIds, query) => {
					Logger.log('ChatSearchSelector.loadSearchComplete', searchIds, query);

					if (query !== this.processedQuery)
					{
						Logger.warn('ChatSearchSelector.loadSearchComplete: incoming query not equal processed, dont need redraw');

						return;
					}

					this.searchItems = searchIds;
					this.showSearchItem = false;
					this.renderSearchResults();

					AnalyticsService.getInstance().sendSearchResult(Type.isArrayFilled(searchIds));
				},
				loadMessageSearchProcessed: (query) => {
					Logger.log('ChatSearchSelector.loadMessageSearchProcessed', query);

					if (query !== this.processedQuery)
					{
						return;
					}

					this.messageState = this.getStartedMessageState();
					this.renderSearchResults();
				},
				loadMessageSearchComplete: (state, query) => {
					Logger.log('ChatSearchSelector.loadMessageSearchComplete', state, query);

					if (query !== this.processedQuery)
					{
						Logger.warn('ChatSearchSelector.loadMessageSearchComplete: incoming query not equal processed, dont need redraw');

						return;
					}

					this.messageState = state;
					this.renderSearchResults();
				},
				loadMessageSearchFailed: (error, query) => {
					Logger.error('ChatSearchSelector.loadMessageSearchFailed', error, query);
				},
			});
		}

		open()
		{
			// a new session has nothing to restore and nothing accumulated, whatever the previous
			// one left behind (ALG-01)
			this.restoreSnapshot = null;
			this.messageState = null;
			this.ui.showSearchBar();

			this.loadRecentSearchFromServer();
			this.isOpen = true;
			this.drawRecent(this.recentItems);

			AnalyticsService.getInstance().sendOpenSearch();
		}

		/**
		 * @private
		 */
		subscribeEvents()
		{
			this.ui.on(EventType.recent.scopeSelected, this.onScopeSelectedHandler);
			this.ui.on(EventType.recent.userTypeText, this.onUserTypeTextHandler);
			this.ui.on(EventType.recent.searchItemSelected, this.onSearchItemSelectedHandler);
			this.ui.on(this.searchSectionButtonEvent, this.searchSectionButtonClickHandler);
			BX.addCustomEvent(EventType.messenger.imFeaturesUpdated, this.onImFeaturesUpdatedHandler);
		}

		unsubscribeEvents()
		{
			this.ui.off(EventType.recent.scopeSelected, this.onScopeSelectedHandler);
			this.ui.off(EventType.recent.userTypeText, this.onUserTypeTextHandler);
			this.ui.off(EventType.recent.searchItemSelected, this.onSearchItemSelectedHandler);
			this.ui.off(this.searchSectionButtonEvent, this.searchSectionButtonClickHandler);
			BX.removeCustomEvent(EventType.messenger.imFeaturesUpdated, this.onImFeaturesUpdatedHandler);
		}

		/**
		 * @param {Array<string>}recentIds
		 */
		drawRecent(recentIds)
		{
			if (this.processedQuery !== '')
			{
				Logger.warn('ChatSearchSelector.loadLatestSearchComplete: search is progress, dont need draw latest search result');

				return;
			}
			const result = [];

			if (ChatSearchSelectorSection.carousel in this.sections)
			{
				result.push(this.getCarouselItem());
			}

			recentIds.forEach((recentId) => {
				const item = this.prepareItemForDrawing(recentId, ChatSearchSelectorSection.recent);

				if (!item)
				{
					Logger.error('ChatSearchSelector.drawRecent: unknown chat or user id', recentId);

					return;
				}

				result.push(item);
			});

			if (this.isRecentLoading)
			{
				result.push(this.getLoadingItem());
			}
			Logger.log('ChatSearchSelector.drawRecent:', result);

			this.updateChatsSectionButton(0);
			this.drawItems(result);
		}

		/**
		 * @private
		 */
		renderSearchResults()
		{
			const chatItems = this.getChatSearchItems();
			const items = [...this.visibleChatItems(chatItems)];

			if (this.showSearchItem && !this.isMessagesLoadingItemShown())
			{
				items.push(this.getSearchingItem());
			}

			if (this.isMessagesEnabled())
			{
				items.push(...this.getMessageSectionItems());
			}

			items.push(...this.getSearchEmptyItems(chatItems));

			this.updateChatsSectionButton(chatItems.length);
			this.updateMessagesSectionButton();

			this.drawItems(items);
		}

		/**
		 * @private
		 * @return {Array<object>}
		 */
		getChatSearchItems()
		{
			const items = [];

			this.searchItems.forEach((searchId) => {
				const item = this.prepareItemForDrawing(searchId, ChatSearchSelectorSection.common);

				if (!item)
				{
					return;
				}

				item.displayedDate = formatDateByDialogId(searchId);
				items.push(item);
			});

			return items;
		}

		/**
		 * The collapsed view belongs to the composite mode only: without the messages section
		 * the chats are drawn exactly as they are today (NM-3).
		 *
		 * @private
		 * @param {Array<object>} chatItems
		 * @return {Array<object>}
		 */
		visibleChatItems(chatItems)
		{
			if (!this.isMessagesEnabled() || this.isChatsExpanded)
			{
				return chatItems;
			}

			return chatItems.slice(0, CHATS_COLLAPSED_SIZE);
		}

		/**
		 * The button lives in the section header, and the chats section has none today, so the
		 * composite mode gives it the header of the layout and takes it back on the way out.
		 * The descriptor is replaced rather than mutated: the default one is shared by every
		 * selector instance.
		 *
		 * @private
		 * @param {number} chatItemsCount
		 */
		updateChatsSectionButton(chatItemsCount)
		{
			if (!this.sections[ChatSearchSelectorSection.common])
			{
				return;
			}

			const defaultSection = CHAT_SEARCH_SELECTOR_DEFAULT_SECTIONS[ChatSearchSelectorSection.common];

			if (!this.isMessagesEnabled())
			{
				this.sections[ChatSearchSelectorSection.common] = defaultSection;

				return;
			}

			const isCollapsed = !this.isChatsExpanded && chatItemsCount > CHATS_COLLAPSED_SIZE;

			this.sections[ChatSearchSelectorSection.common] = {
				...defaultSection,
				title: Loc.getMessage('IMMOBILE_SEARCH_CHATS_SECTION').toUpperCase(),
				buttonText: isCollapsed ? Loc.getMessage('IMMOBILE_SEARCH_CHATS_SHOW_MORE') : '',
			};
		}

		/**
		 * @private
		 */
		updateMessagesSectionButton()
		{
			if (!this.sections[ChatSearchSelectorSection.messages] || !this.isMessagesEnabled())
			{
				return;
			}

			this.sections[ChatSearchSelectorSection.messages] = {
				...CHAT_SEARCH_SELECTOR_DEFAULT_SECTIONS[ChatSearchSelectorSection.messages],
				buttonText: Loc.getMessage(MessageSortPhraseCode[this.getMessageSort()]),
			};
		}

		/**
		 * The strategy drops the accumulated portions and turns loading on synchronously, but its
		 * snapshot reaches the selector only when the request settles — mirror the transition here,
		 * so that the section does not keep the rows of the previous query on screen.
		 *
		 * @private
		 * @return {MessageSearchState}
		 */
		getStartedMessageState()
		{
			return {
				...this.messageState,
				sort: this.getMessageSort(),
				items: [],
				hasNextPage: false,
				error: null,
				loading: true,
			};
		}

		/**
		 * The accumulated rows stay on screen whatever the outcome is: the error row replaces
		 * the loading one and stands at the end of the section (ERR-009, AC-018).
		 *
		 * @private
		 * @return {Array<object>}
		 */
		getMessageSectionItems()
		{
			if (!this.messageState)
			{
				return [];
			}

			const { items, error, hasNextPage } = this.messageState;
			const result = items.map((row) => MessageSearchItem.toListItem(row));

			if (error)
			{
				result.push(...this.getMessagesErrorItems());
			}
			else if (this.isMessagesLoadingItemShown())
			{
				result.push(this.getMessagesLoadingItem());
			}
			else if (hasNextPage)
			{
				result.push(this.getMessagesLoadMoreItem(), ...this.getMessagesTailItems());
			}

			return result;
		}

		/**
		 * @private
		 * @param {Array<object>} chatItems
		 * @return {Array<object>}
		 */
		getSearchEmptyItems(chatItems)
		{
			if (chatItems.length > 0 || !this.messagesRenderedNothing() || !this.bothSettled())
			{
				return [];
			}

			if (!this.isMessagesEnabled())
			{
				return [this.getEmptyItem()];
			}

			// below the section threshold nothing was searched for, so nothing was found either
			return this.queryReachedMessagesThreshold() ? this.getCombinedEmptyItems() : [];
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isMessagesEnabled()
		{
			return this.withMessageSection && this.isMessageSearchAvailable;
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		bothSettled()
		{
			return !this.showSearchItem && this.messagesSettled();
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		messagesSettled()
		{
			return !this.isMessagesEnabled() || !this.messageState?.loading;
		}

		/**
		 * Whether the messages section draws a loading row of its own. Two spinning rows at once
		 * read as two searches gone wrong, so the chats indicator gives way while this one is on
		 * screen. Outside the composite mode the answer is always no, and that indicator behaves
		 * exactly as it does today.
		 *
		 * @private
		 * @return {boolean}
		 */
		isMessagesLoadingItemShown()
		{
			if (!this.isMessagesEnabled() || !this.messageState)
			{
				return false;
			}

			return !this.messageState.error && this.messageState.loading === true;
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		messagesRenderedNothing()
		{
			if (!this.isMessagesEnabled() || !this.messageState)
			{
				return true;
			}

			return this.messageState.error === null && this.messageState.items.length === 0;
		}

		/**
		 * The sort belongs to the strategy: a new search session drops the state of the selector,
		 * but not the choice made in the previous one. Reading it from there keeps the caption of
		 * the section header and the request that is already in flight in step.
		 *
		 * @private
		 * @return {MessageSearchSort}
		 */
		getMessageSort()
		{
			return this.messageState?.sort
				?? this.provider.getMessageSearchState()?.sort
				?? MessageSearchSortValue.date
			;
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		queryReachedMessagesThreshold()
		{
			return getQueryLength(this.processedQuery) >= MESSAGE_SEARCH_MIN_SIZE;
		}

		/**
		 * @private
		 */
		drawItems(items)
		{
			if (!this.isOpen)
			{
				return;
			}

			const currentSections = new Map();
			items.forEach((item) => {
				if (!currentSections.has(item.sectionCode) && !Type.isUndefined(this.sections[item.sectionCode]))
				{
					currentSections.set(item.sectionCode, this.sections[item.sectionCode]);
				}
			});

			this.ui.setSearchResultItems(items, [...currentSections.values()]);
		}

		/**
		 * @private
		 * @param itemId
		 * @param sectionCode
		 * @return {object || null}
		 */
		prepareItemForDrawing(itemId, sectionCode)
		{
			if (DialogHelper.isChatId(itemId))
			{
				const userModel = this.store.getters['usersModel/getById'](Number(itemId));

				if (!userModel)
				{
					return null;
				}

				return RecentSearchUiConverter.toUserSearchItem(userModel, sectionCode);
			}

			if (DialogHelper.isDialogId(itemId))
			{
				const dialogModel = this.store.getters['dialoguesModel/getById'](itemId);

				if (!dialogModel)
				{
					return null;
				}

				return RecentSearchUiConverter.toDialogSearchItem(dialogModel, sectionCode);
			}

			return null;
		}

		/**
		 * @private
		 */
		setSections()
		{
			if (!Type.isArrayFilled(this.enabledSections))
			{
				// own copy: section descriptors are replaced per instance while drawing
				this.sections = { ...CHAT_SEARCH_SELECTOR_DEFAULT_SECTIONS };

				return;
			}

			this.enabledSections.forEach((section) => {
				if (Type.isPlainObject(CHAT_SEARCH_SELECTOR_DEFAULT_SECTIONS[section]))
				{
					this.sections[section] = CHAT_SEARCH_SELECTOR_DEFAULT_SECTIONS[section];
				}
			});
		}

		/**
		 * @private
		 * @return {{sectionCode: string, hideBottomLine: boolean, childItems: RecentCarouselItem[][], type: string}}
		 */
		getCarouselItem()
		{
			const carouselUserItems = this.provider.loadRecentUsers()
				.map((userId) => {
					const user = this.store.getters['usersModel/getById'](userId);

					return RecentSearchUiConverter.toUserCarouselItem(user, ChatSearchSelectorSection.carousel);
				})
			;

			return {
				type: 'carousel',
				sectionCode: ChatSearchSelectorSection.carousel,
				hideBottomLine: true,
				childItems: carouselUserItems,
			};
		}

		/**
		 * @private
		 * @return {{unselectable: boolean, sectionCode: string, id: string, title: string, type: string}}
		 */
		getLoadingItem()
		{
			return {
				id: 'loading',
				title: Loc.getMessage('IMMOBILE_SEARCH_EXPERIMENTAL_LOADING_ITEM'),
				type: 'loading',
				unselectable: true,
				sectionCode: ChatSearchSelectorSection.common,
			};
		}

		/**
		 * @private
		 * @return {{unselectable: boolean, sectionCode: string, id: string, title: string, type: string}}
		 */
		getSearchingItem()
		{
			return {
				id: 'loading',
				title: Loc.getMessage('IMMOBILE_SEARCH_EXPERIMENTAL_SEARCHING_ITEM'),
				type: 'loading',
				unselectable: true,
				sectionCode: ChatSearchSelectorSection.common,
			};
		}

		getEmptyItem()
		{
			return {
				id: 'empty',
				title: Loc.getMessage('IMMOBILE_SEARCH_EXPERIMENTAL_EMPTY_ITEM'),
				type: 'button',
				unselectable: true,
				sectionCode: ChatSearchSelectorSection.common,
			};
		}

		/**
		 * The rows are common for both sections, so they live in the chats one. The native row
		 * draws the title only ([P1.T11]), so the heading and the description are two rows.
		 *
		 * @private
		 * @return {Array<object>}
		 */
		getCombinedEmptyItems()
		{
			return [
				this.getTextItem(
					EmptyItemId.title,
					Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_EMPTY_TITLE'),
					ChatSearchSelectorSection.common,
				),
				this.getTextItem(
					EmptyItemId.description,
					Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_EMPTY_DESCRIPTION', { '#QUERY#': this.lastTypedText }),
					ChatSearchSelectorSection.common,
				),
			];
		}

		/**
		 * @private
		 * @param {string} id
		 * @param {string} title
		 * @param {string} sectionCode
		 * @return {object}
		 */
		getTextItem(id, title, sectionCode)
		{
			return {
				id,
				title,
				type: 'button',
				unselectable: true,
				sectionCode,
			};
		}

		/**
		 * The indicator of the request in flight, the first one and the next portion alike
		 * (TPL-04 row 2).
		 *
		 * @private
		 * @return {object}
		 */
		getMessagesLoadingItem()
		{
			return {
				id: MessageServiceItemId.loading,
				title: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_LOADING'),
				type: 'loading',
				unselectable: true,
				sectionCode: ChatSearchSelectorSection.messages,
			};
		}

		/**
		 * The next portion is asked for by a tap: in the search results mode the list sends
		 * neither display nor scroll events, so there is nothing else to ask by ([P1.T6], Q-1).
		 *
		 * @private
		 * @return {object}
		 */
		getMessagesLoadMoreItem()
		{
			return {
				id: MessageServiceItemId.loadMore,
				title: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_LOAD_MORE'),
				type: 'button',
				sectionCode: ChatSearchSelectorSection.messages,
			};
		}

		/**
		 * On iOS the results list is laid out down to the bottom of the screen, and the tab bar
		 * lies over its last rows and takes their taps. The row asking for the next portion is the
		 * last one of the section, so at the end of the scroll it goes under the bar and cannot be
		 * reached. A blank tail row lifts it back above: it draws no text and no separator, takes
		 * no tap of its own, and so never reaches the routing of the section. Android lays the list
		 * out above the bar and needs no tail.
		 *
		 * @private
		 * @return {Array<object>}
		 */
		getMessagesTailItems()
		{
			if (Application.getPlatform() !== 'ios')
			{
				return [];
			}

			return [{
				id: MessageServiceItemId.spacer,
				title: '',
				type: 'button',
				unselectable: true,
				sectionCode: ChatSearchSelectorSection.messages,
			}];
		}

		/**
		 * The native row draws the title only ([P1.T11]), so the failure is told by two
		 * unselectable rows, and the repeat stands apart as the only tappable one.
		 *
		 * @private
		 * @return {Array<object>}
		 */
		getMessagesErrorItems()
		{
			return [
				this.getTextItem(
					MessageServiceItemId.error,
					Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_ERROR_TITLE'),
					ChatSearchSelectorSection.messages,
				),
				this.getTextItem(
					MessageServiceItemId.errorDescription,
					Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_ERROR_DESCRIPTION'),
					ChatSearchSelectorSection.messages,
				),
				{
					id: MessageServiceItemId.errorRetry,
					title: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_ERROR_RETRY'),
					type: 'button',
					sectionCode: ChatSearchSelectorSection.messages,
				},
			];
		}

		/**
		 * @private
		 */
		loadRecentSearchFromServer()
		{
			void this.provider.loadLatestSearch();
		}

		// region eventHandlers
		/**
		 * @private
		 * @param args
		 */
		onScopeSelected(...args)
		{
			Logger.log('onScopeSelected', args);
		}

		/**
		 * @private
		 * @param {string} text
		 * @param {string} scope
		 */
		onUserTypeText({ text, scope = '' })
		{
			if (!this.isSearchStarted)
			{
				AnalyticsService.getInstance().sendStartSearch();
				this.isSearchStarted = true;
			}

			this.lastTypedText = text;

			const currentQuery = this.getClearQuery(text);

			if (currentQuery.length === 0)
			{
				this.processedQuery = '';
				this.isChatsExpanded = false;
				// the provider leaves before doSearch(), so the cleared field is ours to pass on
				this.stopMessageSearch();
				this.drawRecent(this.recentItems);

				return;
			}

			if (currentQuery === this.processedQuery)
			{
				return;
			}

			this.processedQuery = currentQuery;
			this.isChatsExpanded = false;
			// the accumulated portions belong to the previous query, and a query below the portal
			// threshold reaches no message callback to drop them later (ALG-01)
			this.messageState = null;

			void this.provider.doSearch(currentQuery);
		}

		/**
		 * @private
		 * @param {RecentCarouselItem || object} item
		 */
		onSearchItemSelected(item)
		{
			// the service ids of the section are its own, so its rows are recognised even when the
			// platform echoes a row back without the section it was drawn in
			if (item.sectionCode === ChatSearchSelectorSection.messages || MESSAGE_SERVICE_ITEM_IDS.has(item.id))
			{
				this.onMessageItemSelected(item);

				return;
			}

			const dialogId = item.params && item.params.id ? item.params.id : null;
			if (dialogId === null)
			{
				return;
			}

			this.captureRestoreSnapshot();
			this.selectedItem = item;
			this.provider.saveItemToRecent(dialogId)
				.then(() => {
					this.loadRecentSearchFromServer();
				})
				.catch((error) => {
					Logger.error('ChatSearchSelector.saveItemToRecent', error);
				})
			;

			const skipNestedStrategy = !DialogHelper.createByDialogId(dialogId)?.isCollab;

			serviceLocator.get('dialog-manager').openDialog({
				dialogId,
				skipNestedStrategy,
			})
				.catch((error) => {
					Logger.error('ChatSearchSelector.onSearchItemSelected: open dialog error', error);
				});

			if (!this.isSearchStarted)
			{
				AnalyticsService.getInstance().sendClickRecentSuggest(dialogId, item.sectionCode);
			}

			const selectedSearchItemIndex = this.searchItems.indexOf(String(dialogId));
			if (selectedSearchItemIndex > -1)
			{
				AnalyticsService.getInstance().sendSelectSearchResult(selectedSearchItemIndex);
			}
		}

		/**
		 * The row of a message leaves before the common tail of the chat rows: nothing of it goes
		 * to the recent search results, and none of the chat search analytics is sent. The position
		 * of an event there is the index of a dialogId among the found chats, so a reply from a chat
		 * that was found as well would report the position of that foreign row.
		 *
		 * @private
		 * @param {object} item
		 */
		onMessageItemSelected(item)
		{
			if (item.id === MessageServiceItemId.errorRetry)
			{
				this.retryMessageSearch();

				return;
			}

			if (item.id === MessageServiceItemId.loadMore)
			{
				this.loadMoreMessages();

				return;
			}

			if (MESSAGE_SERVICE_ITEM_IDS.has(item.id))
			{
				return;
			}

			// the chat is pushed over the results, so the session is taken while they are still there
			this.captureRestoreSnapshot();

			MessageOpenHandler.open(item.params, this.provider)
				.catch((error) => {
					Logger.error('ChatSearchSelector.onMessageItemSelected: open message error', error);
				})
			;
		}

		/**
		 * @private
		 * @param {{id: string}} section
		 */
		searchSectionButtonClick(section)
		{
			Logger.log('ChatSearchSelector.searchSectionButtonClick', section);

			if (section?.id === ChatSearchSelectorSection.messages)
			{
				this.showMessageSortMenu();

				return;
			}

			if (section?.id === ChatSearchSelectorSection.common)
			{
				this.expandChatsSection();
			}
		}

		/**
		 * @private
		 * @param {{name: string, value: boolean}} feature
		 */
		onImFeaturesUpdated({ name })
		{
			if (name !== MESSAGE_SEARCH_FEATURE_NAME)
			{
				return;
			}

			// the event carries the portal option alone, while availability also depends on the type
			// of the current user; the pull handler has already written the snapshot the getter reads
			const isAvailable = Feature.isMessageSearchAvailable;
			if (isAvailable === this.isMessageSearchAvailable)
			{
				return;
			}

			Logger.log('ChatSearchSelector.onImFeaturesUpdated', name, isAvailable);

			this.isMessageSearchAvailable = isAvailable;

			if (!isAvailable)
			{
				// the menu is a native layer of its own: the section reset leaves it on the screen
				this.hideMessageSortMenu();
				this.stopMessageSearch();
			}

			if (this.processedQuery === '')
			{
				return;
			}

			// the query is already typed, so the section is asked for it right here: the provider
			// publishes its started state through the callbacks, and they draw the list
			if (this.isMessagesEnabled() && this.provider.startMessageSearch(this.processedQuery))
			{
				return;
			}

			this.renderSearchResults();
		}
		// endregion

		/**
		 * A section header of the native list exposes neither a ref nor a target id, so the menu
		 * has nothing to anchor to. Without a position it falls back to the top right corner of
		 * the screen, far above the button that opened it, hence the explicit bottom sheet.
		 *
		 * @private
		 */
		showMessageSortMenu()
		{
			const currentSort = this.getMessageSort();
			const menu = new PopupMenu({
				sections: [{
					id: MESSAGE_SORT_MENU_SECTION,
					title: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_SORT_TITLE'),
				}],
				items: Object.values(MessageSearchSortValue).map((sort) => ({
					id: sort,
					title: Loc.getMessage(MessageSortPhraseCode[sort]),
					sectionCode: MESSAGE_SORT_MENU_SECTION,
					checked: sort === currentSort,
					onItemSelected: () => this.setMessageSort(sort),
				})),
			});

			this.sortMenu = menu;
			menu.show({ position: PopupMenuPosition.BOTTOM });
		}

		/**
		 * The menu outlives the screen it was opened from — it belongs to the native layer and
		 * closes by nothing of the list. PopupMenu reports no closing of its own, so the instance
		 * is held from the tap that showed it until the session ends.
		 *
		 * @private
		 */
		hideMessageSortMenu()
		{
			if (!this.sortMenu)
			{
				return;
			}

			const menu = this.sortMenu;
			this.sortMenu = null;
			menu.hide();
		}

		/**
		 * The strategy drops the accumulated portions synchronously, so the section switches to
		 * the new sort at once and does not wait for the first portion of it.
		 *
		 * @private
		 * @param {MessageSearchSort} sort
		 */
		setMessageSort(sort)
		{
			if (sort === this.getMessageSort())
			{
				return;
			}

			this.provider.setMessageSort(sort);
			this.messageState = { ...this.getStartedMessageState(), sort };
			this.renderSearchResults();
		}

		/**
		 * @private
		 */
		expandChatsSection()
		{
			if (this.isChatsExpanded)
			{
				return;
			}

			this.isChatsExpanded = true;
			this.renderSearchResults();
		}

		/**
		 * The strategy turns the request on synchronously but publishes its state only when the
		 * portion settles, so the indicator takes the place of the button here — and the list is
		 * left with nothing to ask the next portion by twice. Repeated calls the strategy drops
		 * itself (ALG-01).
		 *
		 * @private
		 */
		loadMoreMessages()
		{
			this.provider.loadMoreMessages();
			this.messageState = { ...this.messageState, loading: true };
			this.renderSearchResults();
		}

		/**
		 * @private
		 */
		retryMessageSearch()
		{
			this.provider.retryMessageSearch();
			this.messageState = { ...this.messageState, error: null, loading: true };
			this.renderSearchResults();
		}

		/**
		 * @private
		 */
		stopMessageSearch()
		{
			this.provider.abortMessageSearch();
			this.provider.resetMessageSearch();
			this.messageState = null;
		}

		/**
		 * The chat rows do not survive close(), so they are taken on the way out — while the
		 * results are still on screen and the chat opened from them is only being pushed over.
		 *
		 * @private
		 */
		captureRestoreSnapshot()
		{
			if (!this.isMessagesEnabled() || this.processedQuery === '')
			{
				return;
			}

			this.restoreSnapshot = {
				processedQuery: this.processedQuery,
				lastTypedText: this.lastTypedText,
				searchItems: [...this.searchItems],
				// the cleared query field asks for them again, and close() has emptied them by then
				recentItems: [...this.recentItems],
				isChatsExpanded: this.isChatsExpanded,
			};
		}

		/**
		 * The list may leave the search mode when a chat opened from the results is pushed over
		 * it ([P1.T11]): on the way back the accumulated search is drawn again, the
		 * messages section from the snapshot of the strategy. The snapshot is consumed, so a
		 * repeated event neither redraws nor duplicates anything.
		 */
		restoreSearch()
		{
			const snapshot = this.restoreSnapshot;
			this.restoreSnapshot = null;

			if (!snapshot || !this.isMessagesEnabled())
			{
				return;
			}

			// the strategy keeps the state of the query it was last asked for, and that is not always
			// the query of the snapshot: typing moves the query of the selector at once while the
			// request of the section waits out the delayed tick, so a chat opened from the local
			// results inside that window leaves the two apart
			const isStateOfSnapshot = this.provider.getMessageSearchQuery() === snapshot.processedQuery;
			const messageState = isStateOfSnapshot ? this.provider.getMessageSearchState() : null;

			if (isStateOfSnapshot && !Type.isArrayFilled(messageState?.items))
			{
				return;
			}

			if (!isStateOfSnapshot)
			{
				// what the strategy accumulated answers another query and is shown to nobody
				this.provider.resetMessageSearch();
			}

			Logger.log('ChatSearchSelector.restoreSearch', snapshot.processedQuery);

			this.messageState = messageState;
			this.processedQuery = snapshot.processedQuery;
			this.lastTypedText = snapshot.lastTypedText;
			this.searchItems = snapshot.searchItems;
			this.recentItems = snapshot.recentItems;
			this.isChatsExpanded = snapshot.isChatsExpanded;
			// nothing is awaited any more: the request of the closed session is dropped
			this.showSearchItem = false;
			this.isOpen = true;

			this.ui.showSearchBar();

			// the section is asked for the restored query anew, exactly as the switched on feature asks
			// for a query already typed: its started state and the list come back by the callback
			if (!isStateOfSnapshot && this.provider.startMessageSearch(snapshot.processedQuery))
			{
				return;
			}

			this.renderSearchResults();
		}

		/**
		 * @private
		 * @param {string} text
		 * @return {string}
		 */
		getClearQuery(text)
		{
			return text.trim().toLocaleLowerCase(env.languageId);
		}

		close()
		{
			this.hideMessageSortMenu();
			this.processedQuery = '';
			this.recentItems = [];
			this.searchItems = [];
			this.isSearchStarted = false;
			// the session is over: what it accumulated is not shown to the next one. The strategy
			// keeps its own state, and that is what restoreSearch() draws from.
			this.messageState = null;

			if (Type.isNil(this.selectedItem))
			{
				AnalyticsService.getInstance().sendCancelSearch();
			}
		}
	}

	module.exports = { ChatSearchSelector };
});
