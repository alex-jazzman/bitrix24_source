/**
 * @module vibecode/catalog/src/renderer
 */
jn.define('vibecode/catalog/src/renderer', (require, exports, module) => {
	const { Loc } = require('loc');
	const { showErrorToast } = require('toast');
	const { dispatch } = require('statemanager/redux/store');
	const { fetchUsersIfNotLoaded } = require('statemanager/redux/slices/users/thunk');
	const { isEqual } = require('utils/object');
	const { createTestIdGenerator } = require('utils/test');
	const { Color, Component, Indent } = require('tokens');
	const { LoadingScreen } = require('layout/ui/loading-screen');
	const { VibeCodeCatalogShelvesView } = require('vibecode/catalog/src/shelves-view');
	const { VibeCodeCatalogSearchResultsView } = require('vibecode/catalog/src/search-results-view');
	const { VibeCodeCatalogStatefulList } = require('vibecode/catalog/src/stateful-list');
	const { VibeCodeCatalogSelectionPager } = require('vibecode/catalog/src/selection-pager');
	const { Area } = require('ui-system/layout/area');
	const { Box } = require('ui-system/layout/box');
	const { ChipInnerTab } = require('ui-system/blocks/chips/chip-inner-tab');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Icon } = require('ui-system/blocks/icon');
	const {
		VibeCodeCatalogEmptyAppsState,
	} = require('vibecode/catalog/src/empty-states/empty-apps-state');
	const {
		VibeCodeCatalogFavoriteEmptyState,
	} = require('vibecode/catalog/src/empty-states/favorite-empty-state');
	const {
		VibeCodeCatalogSearchEmptyState,
	} = require('vibecode/catalog/src/empty-states/search-empty-state');
	const { renderVibeCodeCatalogState } = require('vibecode/catalog/src/empty-states/state');
	const {
		DEFAULT_ITEMS_LOAD_LIMIT,
		STATEFUL_LIST_CACHE_TTL,
		VibeCodeCatalogProvider,
	} = require('vibecode/catalog/src/provider');
	const {
		CATALOG_SELECTION,
		CATALOG_TAB,
		CONTENT_BOTTOM_PADDING,
		VIBECODE_ITEM_TYPE,
		VIBECODE_PULL_CONFIG,
	} = require('vibecode/catalog/src/const');
	const { VibeCodeCatalogAppCreation } = require('vibecode/catalog/src/app-creation');
	const { VibeCodeCatalogHeaderController } = require('vibecode/catalog/src/header-controller');
	const { VibeCodeCatalogItemActionsController } = require('vibecode/catalog/src/item-actions-controller');
	const { VibeCodeCatalogItemsFactory } = require('vibecode/catalog/src/items-factory');
	const { VibeCodeCatalogSearchController } = require('vibecode/catalog/src/search-controller');
	const { normalizePositiveInteger } = require('vibecode/catalog/src/utils');

	let catalogSession = 0;

	class VibeCodeCatalogRenderer extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.provider = new VibeCodeCatalogProvider(props);
			this.getTestId = createTestIdGenerator({
				prefix: props.testId || 'vibecode-catalog',
			});
			this.appCreation = new VibeCodeCatalogAppCreation({
				provider: this.provider,
				getParentWidget: () => this.getParentWidget(),
				getTitle: () => this.getHeaderTitle(),
			});
			this.searchController = new VibeCodeCatalogSearchController(this);
			this.headerController = new VibeCodeCatalogHeaderController(this);
			this.itemActionsController = new VibeCodeCatalogItemActionsController(this);
			this.statefulListRef = null;
			this.searchResultsRef = null;
			/** @type {Map<string, VibeCodeCatalogSelectionPager>} the only owner of the shelf rows */
			this.shelfPagers = new Map();
			this.shelfRefs = new Map();
			this.shelvesOffset = 0;
			this.isDisposed = false;
			this.requestSession = `${Date.now()}-${++catalogSession}`;
			this.requestGeneration = 0;
			this.requestContext = null;
			this.overviewExecutor = null;
			this.hiddenWidgets = new Set();
			this.visibilityHandlers = [];
			this.refreshWhenShown = false;
			this.removedItemIds = new Set();
			const initialSearchQuery = this.searchController.getInitialSearchQuery(props);
			this.userPickedState = initialSearchQuery !== '' || Object.values(CATALOG_TAB).includes(props.tab);
			this.initialTabApplied = false;
			this.state = {
				listData: null,
				overview: null,
				isLoading: true,
				loadError: false,
				searchQuery: initialSearchQuery,
				catalogTab: this.provider.normalizeTab(props.tab),
				listItemsCount: null,
				shelvesHeight: 1,
			};
			this.syncProviderParams();
			this.requestContext = this.provider.createRequestContext();
		}

		componentDidMount()
		{
			this.headerController.syncHeaderState();
			this.headerController.syncCreateButtonState();
			BX.addCustomEvent('onAppActive', this.handleAppActive);
			this.bindVisibilityEvents();
			this.refreshCatalogOverview();
		}

		componentWillReceiveProps(props)
		{
			const previousContext = this.getRequestContext();
			this.provider.setParams(this.getProviderParams(props));
			const nextContext = this.provider.createRequestContext();
			if (previousContext.portal !== nextContext.portal
				|| previousContext.user !== nextContext.user
				|| previousContext.previewUserId !== nextContext.previewUserId)
			{
				this.clearShelves();
				this.shelvesOffset = 0;
				this.startRequestGeneration(props);
				this.setState({ listData: null, overview: null, isLoading: true, loadError: false });
				this.refreshCatalogOverview();
			}
		}

		componentDidUpdate(prevProps, prevState)
		{
			if (
				!isEqual(prevState.listData, this.state.listData)
				|| prevState.isLoading !== this.state.isLoading
				|| prevState.loadError !== this.state.loadError
				|| prevState.listItemsCount !== this.state.listItemsCount
				|| prevState.catalogTab !== this.state.catalogTab
				|| prevState.overview !== this.state.overview
				|| prevProps.hideHeader !== this.props.hideHeader
			)
			{
				this.headerController.syncHeaderState();
				this.headerController.syncCreateButtonState();
			}
		}

		componentWillUnmount()
		{
			this.isDisposed = true;
			this.invalidateRequests();
			BX.removeCustomEvent('onAppActive', this.handleAppActive);
			this.unbindVisibilityEvents();
			this.headerController.dispose();
			this.searchController.unbindSearchBar();
			this.itemActionsController.dispose();
		}

		/**
		 * A catalog under another screen or in a hidden tab does not reload on app activation:
		 * it refreshes once when shown again. The refresh covers the overview and the current
		 * selection; shelves of another tab are only marked dirty and reload when shown.
		 */
		handleAppActive = () => {
			if (!this.isCatalogVisible())
			{
				this.refreshWhenShown = true;

				return;
			}

			this.reloadStatefulList();
		};

		isCatalogVisible()
		{
			return this.hiddenWidgets.size === 0;
		}

		bindVisibilityEvents()
		{
			const widgets = new Set([this.props.layout, this.props.headerLayout]);
			widgets.forEach((widget) => {
				if (typeof widget?.on !== 'function')
				{
					return;
				}

				const handlers = {
					onViewShown: () => this.handleWidgetShown(widget),
					onViewHidden: () => this.hiddenWidgets.add(widget),
				};
				Object.entries(handlers).forEach(([event, handler]) => {
					widget.on(event, handler);
					this.visibilityHandlers.push({ widget, event, handler });
				});
			});
		}

		unbindVisibilityEvents()
		{
			this.visibilityHandlers.forEach(({ widget, event, handler }) => {
				widget.removeEventListener?.(event, handler);
			});
			this.visibilityHandlers = [];
			this.hiddenWidgets.clear();
		}

		handleWidgetShown(widget)
		{
			this.hiddenWidgets.delete(widget);
			if (this.refreshWhenShown && this.isCatalogVisible())
			{
				this.refreshWhenShown = false;
				this.reloadStatefulList();
			}
		}

		invalidateRequests()
		{
			this.requestGeneration += 1;
			this.overviewExecutor?.abortCurrentRequest();
			this.overviewExecutor = null;
			this.statefulListRef?.abortPageRequests();
			this.searchResultsRef?.abort();
			this.shelfPagers.forEach((pager) => pager.abort());
		}

		startRequestGeneration(props = this.props, overrides = {})
		{
			this.invalidateRequests();
			this.provider.setParams({ ...this.getProviderParams(props), ...overrides });
			this.requestContext = this.provider.createRequestContext();
		}

		getRequestContext = () => this.requestContext;

		isRequestContextCurrent = (context) => {
			const current = this.provider.createRequestContext();

			return !this.isDisposed
				&& context?.generation === this.requestContext.generation
				&& context.portal === current.portal
				&& context.user === current.user
				&& context.previewUserId === current.previewUserId;
		};

		getCatalogCounts()
		{
			return this.state.overview?.counts ?? null;
		}

		getNewAppsCount()
		{
			return this.state.overview?.shelves?.find((shelf) => shelf.key === CATALOG_SELECTION.NEW)?.count ?? 0;
		}

		/**
		 * @param {number} delta
		 */
		adjustNewAppsCount(delta)
		{
			if (!Number.isInteger(delta))
			{
				return;
			}

			this.setNewAppsCount(this.getNewAppsCount() + delta);
		}

		/**
		 * @param {number} count
		 */
		setNewAppsCount(count)
		{
			const overview = this.state.overview;
			const nextCount = Math.max(count, 0);
			if (!overview || nextCount === this.getNewAppsCount())
			{
				return;
			}

			this.shelfPagers.get(CATALOG_SELECTION.NEW)?.setTotal(nextCount);
			this.setState({ overview: this.withNewAppsCount(overview, nextCount) });
		}

		withNewAppsCount(overview, count)
		{
			return {
				...overview,
				shelves: overview.shelves.map((shelf) => (
					shelf.key === CATALOG_SELECTION.NEW ? { ...shelf, count } : shelf
				)),
			};
		}

		getCatalogShelves()
		{
			return (this.state.overview?.shelves ?? []).map((shelf) => {
				const pager = this.shelfPagers.get(shelf.key);

				return pager?.loaded ? { ...shelf, count: pager.total } : shelf;
			}).filter((shelf) => shelf.count > 0);
		}

		refreshCatalogOverview = () => {
			if (this.isDisposed)
			{
				return;
			}

			this.overviewExecutor?.abortCurrentRequest();
			const context = this.getRequestContext();
			const executor = this.provider.createOverviewExecutor(context);
			this.overviewExecutor = executor;
			const isCurrent = () => this.overviewExecutor === executor && this.isRequestContextCurrent(context);
			let hasUsableOverview = false;
			const handleError = (error) => {
				if (!hasUsableOverview || this.provider.isNoAccessError(error))
				{
					this.handleCatalogRequestError(error, context);
				}
			};

			const handleResponse = (response, fromCache) => {
				if (!isCurrent())
				{
					return;
				}

				let overview = null;
				try
				{
					overview = this.provider.normalizeOverviewResponse(response);
				}
				catch (error)
				{
					if (!fromCache || this.provider.isNoAccessError(error))
					{
						handleError(error);
					}

					return;
				}

				hasUsableOverview = true;
				if (fromCache)
				{
					this.setState({
						overview,
						isLoading: false,
						listData: { ...this.getListData(), isAvailable: true },
					});

					return;
				}

				this.provider.markCacheFresh(context, 'overview');
				overview.shelves.forEach((shelf) => this.shelfPagers.get(shelf.key)?.setTotal(shelf.count));
				const applyDefault = !this.initialTabApplied && !this.userPickedState && this.getSearchQuery() === '';
				this.initialTabApplied = true;
				this.setState({
					overview,
					isLoading: false,
					listData: { ...this.getListData(), isAvailable: true },
				}, () => {
					if (applyDefault && this.isRequestContextCurrent(context) && !this.userPickedState && this.getSearchQuery() === '')
					{
						this.changeCatalogState(overview.defaultTab);
					}
				});
			};
			executor.setCacheHandler((response) => handleResponse(response, true));
			executor.setHandler((response) => handleResponse(response, false));
			executor.setTimeoutHandler(this.props.requestTimeoutInMilliseconds ?? 60000, () => {
				if (isCurrent())
				{
					handleError({ errors: [{ code: 'NETWORK_ERROR' }] });
					executor.abortCurrentRequest();
					this.overviewExecutor = null;
				}
			});

			// eslint-disable-next-line consistent-return -- Disposed renderers return synchronously without a request.
			return executor.call(this.provider.canUseCache(context, 'overview'))
				.catch((error) => {
					if (isCurrent())
					{
						handleError(error);
					}
				})
				.finally(() => {
					if (this.overviewExecutor === executor)
					{
						this.overviewExecutor = null;
					}
				});
		};

		handleCatalogRequestError = (response, context, { keepRows = false } = {}) => {
			if (!this.isRequestContextCurrent(context))
			{
				return;
			}

			const error = this.provider.normalizeError(response);
			if (this.provider.isNoAccessError(error))
			{
				this.startRequestGeneration();
				this.statefulListRef?.setState({ items: [], allItemsLoaded: true });
				this.clearShelves();
				this.setState({
					overview: null,
					listData: { ...this.provider.getDefaultListData(), isAvailable: false },
					listItemsCount: 0,
					isLoading: false,
					loadError: false,
				});

				return;
			}

			// A failed next page keeps the loaded rows: the same cursor is requested again on scroll.
			const isNextPage = context?.cursor !== null && context?.cursor !== undefined;
			if (keepRows || isNextPage || (this.getCatalogState() === CATALOG_TAB.SHELVES
				&& [...this.shelfPagers.values()].some((pager) => pager.loaded)))
			{
				showErrorToast({ message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_LOAD_ERROR_TITLE') }, this.getParentWidget());
				this.setState({ isLoading: false });

				return;
			}

			this.setState({ isLoading: false, loadError: error });
		};

		getProvider()
		{
			return this.provider;
		}

		getParentWidget()
		{
			return this.props.layout ?? PageManager;
		}

		getHeaderWidget()
		{
			return this.props.headerLayout ?? this.getParentWidget();
		}

		getListData()
		{
			return this.state.listData ?? this.getProvider().getDefaultListData();
		}

		getHeaderTitle()
		{
			return Loc.getMessage('MOBILE_VIBECODE_CATALOG_TITLE_TEXT');
		}

		isItemClickOpensChat()
		{
			return this.getListData().itemClickOpensChat === true;
		}

		updateItemClickOpensChat(responseData, context)
		{
			if (!this.isRequestContextCurrent(context))
			{
				return;
			}

			const itemClickOpensChat = responseData?.itemClickOpensChat === true;
			if (this.isItemClickOpensChat() !== itemClickOpensChat)
			{
				this.setState({
					listData: { ...this.getListData(), itemClickOpensChat },
				});
			}
		}

		isHeaderHidden()
		{
			return this.props.hideHeader === true;
		}

		isNested()
		{
			return this.props.isNested === true;
		}

		getSearchQuery()
		{
			return this.searchController.getSearchQuery();
		}

		getCatalogState()
		{
			return this.state.catalogTab;
		}

		shouldShowHiddenBadge()
		{
			return this.getCatalogState() === CATALOG_TAB.ARCHIVE;
		}

		getProviderParams(props = this.props)
		{
			const query = this.getSearchQuery();

			return {
				...props,
				q: query,
				tab: this.getCatalogState(),
				selection: query
					? CATALOG_SELECTION.SEARCH
					: (this.getCatalogState() === CATALOG_TAB.SHELVES ? null : this.getCatalogState()),
				generation: `${this.requestSession}-${this.requestGeneration}`,
			};
		}

		syncProviderParams()
		{
			this.getProvider().setParams(this.getProviderParams());
		}

		getStatefulListCacheName()
		{
			return this.provider.getCacheName(this.getRequestContext());
		}

		getStatefulListActionName()
		{
			return this.provider.getActionName();
		}

		getStatefulListActionParams()
		{
			return this.provider.getActionParams({}, this.getRequestContext());
		}

		reloadStatefulList = () => {
			if (this.isDisposed)
			{
				return;
			}

			this.startRequestGeneration();
			this.shelfPagers.forEach((pager) => pager.markDirty());
			this.setState({ listItemsCount: null, loadError: false }, () => {
				if (!this.getSearchQuery())
				{
					this.reloadCurrentSelection({ keepRows: true });
				}
				this.refreshCatalogOverview();
			});
		};

		/**
		 * Called without a search query only: search results re-read themselves on a new generation.
		 * A re-read of the same selection refills the loaded range before replacing its rows;
		 * a switch to another selection starts from an empty list.
		 *
		 * @param {{ keepRows?: boolean }} [options]
		 */
		reloadCurrentSelection({ keepRows = false } = {})
		{
			if (this.getCatalogState() === CATALOG_TAB.SHELVES)
			{
				this.shelfRefs.forEach((shelf) => {
					void shelf.refresh();
				});
			}

			if (this.getRequestContext().selection !== null && this.statefulListRef)
			{
				this.statefulListRef.reload({
					actionParams: { loadItems: this.getStatefulListActionParams() },
					skipItems: keepRows,
				}, { useCache: true, catalogContext: this.getRequestContext() });
			}
		}

		bindStatefulListRef = (ref) => {
			this.statefulListRef = ref;
		};

		handleRefresh = () => {
			this.reloadStatefulList();
		};

		handleCatalogStateChange = (tab) => {
			this.userPickedState = true;
			this.changeCatalogState(tab);
		};

		changeCatalogState(tab)
		{
			const nextTab = this.provider.normalizeTab(tab);
			if (nextTab === this.getCatalogState() || this.isDisposed)
			{
				return;
			}

			if (this.getSearchQuery())
			{
				this.setState({ catalogTab: nextTab });

				return;
			}

			this.startRequestGeneration(this.props, {
				tab: nextTab,
				selection: nextTab === CATALOG_TAB.SHELVES ? null : nextTab,
			});
			this.setState({ catalogTab: nextTab, listItemsCount: null, loadError: false }, () => {
				if (!this.isDisposed)
				{
					this.reloadCurrentSelection();
					this.refreshCatalogOverview();
				}
			});
		}

		handleSearchQueryChange(query)
		{
			this.userPickedState = true;
			const wasSearching = this.getSearchQuery() !== '';
			this.startRequestGeneration(this.props, {
				q: query,
				selection: query
					? CATALOG_SELECTION.SEARCH
					: (this.getCatalogState() === CATALOG_TAB.SHELVES ? null : this.getCatalogState()),
			});
			if (query)
			{
				this.statefulListRef = null;
			}
			else if (wasSearching)
			{
				this.searchResultsRef = null;
			}
			this.setState({ searchQuery: query, listItemsCount: null, loadError: false }, () => {
				if (!this.isDisposed && !query)
				{
					this.refreshCatalogOverview();
				}
			});
		}

		handleStatefulListItemsLoaded = (responseData = null, renderType = null, config = {}) => {
			if (!responseData || !this.isRequestContextCurrent(config.context))
			{
				return;
			}

			const fromCache = renderType === 'cache';
			const guardConfig = { ...config, fromCache };
			this.itemActionsController.applyPendingFavoriteGuards(responseData, guardConfig);
			this.itemActionsController.applyPendingReactionGuards(responseData, guardConfig);

			this.onStatefulListItemsLoaded(responseData, config);

			const currentListData = this.getListData();
			const nextListData = this.getProvider().mergeLoadedListData(currentListData, responseData);
			if (!this.getProvider().isListMetadataChanged(currentListData, nextListData))
			{
				return;
			}

			this.setState({
				listData: nextListData,
			});
		};

		onStatefulListItemsLoaded(responseData = {}, config = {})
		{
			this.preloadOwners(responseData?.items);
			this.updateListItemsCount(responseData, config);
		}

		updateListItemsCount(responseData = {}, config = {})
		{
			const responseItems = Array.isArray(responseData?.items) ? responseData.items : [];
			const currentItems = this.statefulListRef?.getItems() ?? [];
			const isFirstPage = Number(config?.navigation?.page ?? 1) === 1;
			const listItemsCount = isFirstPage
				? responseItems.length
				: new Set([...currentItems, ...responseItems].map(({ id }) => id)).size
			;

			if (listItemsCount !== this.state.listItemsCount)
			{
				this.setState({ listItemsCount });
			}
		}

		setListItemsCount(listItemsCount)
		{
			if (listItemsCount !== this.state.listItemsCount)
			{
				this.setState({ listItemsCount });
			}
		}

		preloadOwners(items = [])
		{
			const ownerIds = [...new Set(
				(Array.isArray(items) ? items : [])
					.map((item) => normalizePositiveInteger(item?.owner?.id))
					.filter((ownerId) => ownerId !== null),
			)];

			if (ownerIds.length === 0)
			{
				return;
			}

			void dispatch(fetchUsersIfNotLoaded({ userIds: ownerIds })).catch(console.error);
		}

		rememberRemovedItem(itemId)
		{
			const normalizedId = String(itemId ?? '');
			if (normalizedId === '')
			{
				return;
			}

			this.removedItemIds.add(normalizedId);
		}

		withoutRemovedItems = (items = []) => {
			return items.filter((item) => !this.removedItemIds.has(String(item?.id ?? '')));
		};

		prepareStatefulListItems = (items = []) => {
			const visibleItems = this.withoutRemovedItems(items);

			return visibleItems.map((item, index) => ({
				...item,
				isLast: index === visibleItems.length - 1,
				isNextPinned: visibleItems[index + 1]?.isPinned === true,
			}));
		};

		isAllStatefulListItemsLoaded = ({ response, items = [], itemsLoadLimit = DEFAULT_ITEMS_LOAD_LIMIT }) => {
			return this.getProvider().isAllItemsLoaded({
				response,
				items,
				itemsLoadLimit,
			});
		};

		render()
		{
			return Box(
				{
					testId: this.getTestId(),
					resizableByKeyboard: true,
					safeArea: {
						top: false,
						bottom: true,
					},
					style: {
						flex: 1,
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				this.renderCatalogTabs(),
				this.renderContent(),
				this.renderCreateOverlay(),
			);
		}

		renderCatalogTabs()
		{
			if (!this.getListData().isAvailable)
			{
				return null;
			}

			return ScrollView(
				{
					testId: this.getTestId('tabs'),
					horizontal: true,
					showsHorizontalScrollIndicator: false,
					style: {
						height: Component.itbChipHeight.toNumber() + Indent.XL2.toNumber(),
						flexGrow: 0,
						flexShrink: 0,
					},
				},
				View(
					{
						style: {
							flexDirection: 'row',
							paddingHorizontal: Component.paddingLr.toNumber(),
						},
					},
					...this.headerController.getCatalogTabs().map(({ id, title, counterValue }) => ChipInnerTab({
						testId: this.getTestId(`tab-${id}`),
						text: title,
						counterValue,
						selected: this.getCatalogState() === id,
						onClick: () => this.headerController.handleCatalogStateSelected(id),
						style: {
							flexShrink: 0,
							marginRight: Indent.S.toNumber(),
						},
					})),
				),
			);
		}

		renderCreateOverlay()
		{
			if (!this.headerController.shouldShowCreateButton())
			{
				return null;
			}

			return View(
				{
					testId: this.getTestId('create-overlay'),
					style: {
						position: 'absolute',
						right: Component.paddingLr.toNumber(),
						bottom: Indent.XL4.toNumber(),
						zIndex: 1,
					},
				},
				this.renderCreateButton(),
			);
		}

		renderCreateButton = (props = {}) => View(
			{ style: { alignItems: 'flex-end' } },
			Button({
				...props,
				testId: this.getTestId('create-button'),
				text: this.headerController.getCreateButtonTitle(),
				leftIcon: Icon.PLUS,
				design: ButtonDesign.FILLED,
				size: ButtonSize.L,
				stretched: false,
				onClick: this.headerController.handleCreateButtonClick,
			}),
		);

		renderContent()
		{
			const { loadError, isLoading, shelvesHeight } = this.state;
			const listData = this.getListData();

			if (loadError)
			{
				return renderVibeCodeCatalogState({
					testId: this.getTestId('error'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_LOAD_ERROR_TITLE'),
					description: Loc.getMessage('MOBILE_VIBECODE_CATALOG_LOAD_ERROR_DESCRIPTION'),
					actionText: Loc.getMessage('MOBILE_VIBECODE_CATALOG_RETRY'),
					onActionClick: this.handleRefresh,
				});
			}

			if (isLoading)
			{
				return this.renderItemsSection(
					LoadingScreen({
						testId: this.getTestId('loading-inline'),
					}),
				);
			}

			if (!listData.isAvailable)
			{
				return renderVibeCodeCatalogState({
					testId: this.getTestId('unavailable'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_UNAVAILABLE_TITLE'),
					actionText: Loc.getMessage('MOBILE_VIBECODE_CATALOG_RETRY'),
					onActionClick: this.handleRefresh,
				});
			}

			return this.renderItemsSection(!this.getSearchQuery() && this.getCatalogState() === CATALOG_TAB.SHELVES
				? new VibeCodeCatalogShelvesView({
					renderer: this,
					shelves: this.getCatalogShelves(),
					height: shelvesHeight,
					initialOffset: this.shelvesOffset,
					onScrollOffsetChange: this.handleShelvesScroll,
				})
				: this.renderItems());
		}

		handleShelvesScroll = (offset) => {
			this.shelvesOffset = offset;
		};

		resetTitleLoader = () => {};

		renderItems()
		{
			if (this.getSearchQuery())
			{
				return new VibeCodeCatalogSearchResultsView({
					generation: this.getRequestContext().generation,
					renderer: this,
				});
			}

			if (this.getRequestContext().selection === null)
			{
				return null;
			}
			const analyticsSelection = this.getRequestContext().selection;

			return new VibeCodeCatalogStatefulList({
				provider: this.provider,
				getRequestContext: this.getRequestContext,
				isRequestContextCurrent: this.isRequestContextCurrent,
				onCatalogError: this.handleCatalogRequestError,
				onReloadSelection: this.reloadStatefulList,
				testId: this.getTestId('stateful-list'),
				layout: this.getParentWidget(),
				ref: this.bindStatefulListRef,
				needInitMenu: false,
				isShowFloatingButton: false,
				pull: VIBECODE_PULL_CONFIG,
				// a field patch of a confirmed mutation changes the row in place
				animationTypes: { updateRows: 'none' },
				cacheName: this.getStatefulListCacheName(),
				ajaxCacheTtl: STATEFUL_LIST_CACHE_TTL,
				showTitleLoader: this.resetTitleLoader,
				hideTitleLoader: this.resetTitleLoader,
				actions: {
					loadItems: this.getStatefulListActionName(),
				},
				actionParams: {
					loadItems: this.getStatefulListActionParams(),
				},
				actionCallbacks: {
					loadItems: this.handleStatefulListItemsLoaded,
				},
				itemType: VIBECODE_ITEM_TYPE,
				itemFactory: VibeCodeCatalogItemsFactory,
				itemsLoadLimit: DEFAULT_ITEMS_LOAD_LIMIT,
				itemParams: this.getItemParams(analyticsSelection),
				itemDetailOpenHandler: this.itemActionsController.handleItemClick,
				viewabilityConfig: { itemVisiblePercentThreshold: 50, waitForInteraction: false },
				onItemsViewable: (items) => this.itemActionsController.handleCardsView(items, analyticsSelection),
				onBeforeItemsRender: this.prepareStatefulListItems,
				onBeforeItemsSetState: this.withoutRemovedItems,
				getEmptyListComponent: this.renderStatefulListEmptyComponent,
				isAllItemsLoaded: this.isAllStatefulListItemsLoaded,
			});
		}

		/**
		 * @param {string} selection
		 * @param {function(): void} onChange
		 * @return {VibeCodeCatalogSelectionPager}
		 */
		createSelectionPager(selection, onChange)
		{
			return new VibeCodeCatalogSelectionPager({
				selection,
				onChange,
				provider: this.provider,
				getRequestContext: this.getRequestContext,
				isContextCurrent: this.isRequestContextCurrent,
				onPage: this.handleSelectionPage,
				onNoAccess: this.handleCatalogRequestError,
				timeout: this.props.requestTimeoutInMilliseconds,
			});
		}

		/**
		 * Every page of a shelf or a search section passes through here before its rows are kept.
		 */
		handleSelectionPage = (data, context, fromCache = false) => {
			this.updateItemClickOpensChat(data, context);
			this.itemActionsController.applyPendingReactionGuards(data, { context, fromCache });
			this.itemActionsController.applyPendingFavoriteGuards(data, { context, fromCache });
			this.preloadOwners(data.items);
		};

		/**
		 * @param {string} key
		 * @return {VibeCodeCatalogSelectionPager}
		 */
		getShelfPager(key)
		{
			if (!this.shelfPagers.has(key))
			{
				this.shelfPagers.set(key, this.createSelectionPager(key, () => this.shelfRefs.get(key)?.update()));
			}

			return this.shelfPagers.get(key);
		}

		clearShelves()
		{
			this.shelfPagers.forEach((pager) => pager.abort());
			this.shelfPagers.clear();
		}

		bindSearchResultsRef(ref)
		{
			this.searchResultsRef = ref;
		}

		unbindSearchResultsRef(ref)
		{
			if (this.searchResultsRef === ref)
			{
				this.searchResultsRef = null;
			}
		}

		updateSearchItem(itemId, patch)
		{
			this.searchResultsRef?.updateItem(itemId, patch);
		}

		getItemParams(analyticsSelection = this.getRequestContext().selection)
		{
			return {
				analyticsSelection,
				contentBottomPadding: CONTENT_BOTTOM_PADDING,
				actionButtonClickHandler: this.itemActionsController.handleItemActionClick,
				itemLongClickHandler: this.itemActionsController.handleItemLongClick,
				reactionClickHandler: this.itemActionsController.handleReactionClick,
				reactionReadOnly: this.provider.getPreviewUserId() !== null,
				favoriteClickHandler: this.itemActionsController.handleShelfFavoriteClick,
				favoriteReadOnly: this.provider.getPreviewUserId() !== null,
				showHiddenBadge: this.shouldShowHiddenBadge(),
			};
		}

		/**
		 * @param {number|string} itemId
		 */
		removeShelfItem(itemId, { newTotalAdjusted = false } = {})
		{
			let removed = false;
			this.shelfPagers.forEach((pager) => {
				removed = pager.removeItem(itemId, {
					adjustTotal: !newTotalAdjusted || pager.selection !== CATALOG_SELECTION.NEW,
				}) || removed;
			});
			if (removed && this.state.overview)
			{
				// an emptied shelf leaves the screen
				this.setState({ overview: { ...this.state.overview } });
			}
		}

		updateShelfItem(itemId, patch)
		{
			this.shelfPagers.forEach((pager) => pager.patchItem(itemId, patch));
		}

		renderItemsSection(content)
		{
			return Area(
				{
					testId: this.getTestId('items-area'),
					excludePaddingSide: {
						horizontal: true,
						bottom: true,
					},
					style: {
						flex: 1,
					},
				},
				View(
					{
						onLayout: ({ height }) => {
							if (height > 0 && height !== this.state.shelvesHeight)
							{
								this.setState({ shelvesHeight: height });
							}
						},
						style: {
							flex: 1,
						},
					},
					content,
				),
			);
		}

		renderStatefulListEmptyComponent = () => {
			if (!this.getListData().isAvailable)
			{
				return renderVibeCodeCatalogState({
					testId: this.getTestId('unavailable'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_UNAVAILABLE_TITLE'),
					actionText: Loc.getMessage('MOBILE_VIBECODE_CATALOG_RETRY'),
					onActionClick: this.handleRefresh,
				});
			}

			if (this.getSearchQuery())
			{
				return VibeCodeCatalogSearchEmptyState({
					testId: this.getTestId('empty'),
				});
			}

			if (this.getCatalogState() === CATALOG_TAB.ARCHIVE)
			{
				return renderVibeCodeCatalogState({
					testId: this.getTestId('empty'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_ARCHIVE_EMPTY_TITLE'),
				});
			}

			if (this.getCatalogState() === CATALOG_TAB.FAVORITE)
			{
				return VibeCodeCatalogFavoriteEmptyState({
					testId: this.getTestId('empty'),
				});
			}

			return VibeCodeCatalogEmptyAppsState({
				testId: this.getTestId('empty'),
				onActionClick: this.appCreation.isAvailable() ? this.headerController.handleCreateButtonClick : null,
			});
		};
	}

	module.exports = {
		VibeCodeCatalogRenderer,
	};
});
