/**
 * @module disk/file-grid/base
 */
jn.define('disk/file-grid/base', (require, exports, module) => {
	const { Alert } = require('alert');
	const { Haptics } = require('haptics');
	const { Loc } = require('loc');
	const { Color } = require('tokens');
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');
	const { isEqual, isEmpty } = require('utils/object');
	const {
		NativeViewerMediaTypes,
		openNativeViewer,
		getNativeViewerMediaType,
		getExtension,
		getMimeType,
	} = require('utils/file');
	const { qrauth } = require('qrauth/utils');
	const { showToast, showErrorToast } = require('toast');
	const { Icon } = require('assets/icons');

	const { Box } = require('ui-system/layout/box');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { LoadingScreenComponent } = require('layout/ui/loading-screen');
	const { AhaMoment } = require('ui-system/popups/aha-moment');

	const { SearchLayout } = require('layout/ui/search-bar');
	const { TypeGenerator } = require('layout/ui/stateful-list/type-generator');
	const { StatefulList } = require('layout/ui/stateful-list');
	const {
		DiskPull,
		UnifiedLinkPullStrategy,
		buildPullListMessage: buildListMessage,
		createCommandExistsMiddleware,
		createCommandAllowedMiddleware,
		createResolveObjectIdMiddleware,
		createResolveActionTypeMiddleware,
		createAddedObjectRecipientsMiddleware,
		createUpdateObjectsOnlyFromCurrentFolderMiddleware,
		createUpdateObjectsOnlyFromCurrentStatefulListMiddleware,
		isParentFolderOnlyRecipient,
	} = require('disk/pull');
	const { ListItemType, ListItemsFactory } = require('disk/simple-list/items');

	const { usersUpserted, usersAdded } = require('statemanager/redux/slices/users');
	const { batchActions } = require('statemanager/redux/batched-actions');
	const store = require('statemanager/redux/store');
	const { dispatch } = store;
	const { filesAddedFromServer, filesUpsertedFromServer } = require('disk/statemanager/redux/slices/files');
	const { storagesAdded, storagesUpserted } = require('disk/statemanager/redux/slices/storages');
	const { observeListChange } = require('disk/statemanager/redux/slices/files/observers/stateful-list');
	const { selectById, selectEntities, selectRightsById } = require('disk/statemanager/redux/slices/files/selector');
	const {
		selectSortingOrder,
		selectSortingType,
		setFeatures,
		setSortingOrder,
		setSortingType,
	} = require('disk/statemanager/redux/slices/settings');

	const { FolderContextType, FileType } = require('disk/enum');
	const { FileGridMoreMenu, FileGridSorting, FileGridFilter } = require('disk/file-grid/navigation');
	const { CreateFolderDialog } = require('disk/dialogs/create-folder');
	const { DiskUploader } = require('disk/uploader');
	const { createBoard } = require('disk/create-board');
	const { finalizePendingRemovals } = require('disk/remove');
	const { getUnifiedLinkDataWithRights } = require('disk/opener/unified-link/rest');

	const ACCESS_DENIED_ERROR_CODES = new Set(['FORBIDDEN', 'ACCESS_DENIED']);

	/**
	 * @abstract
	 */
	class BaseFileGrid extends LayoutComponent
	{
		#unifiedLinkOpenInProgress = false;

		constructor(props)
		{
			super(props);

			/** @type {DiskStorage|null} */
			this.storage = null;
			this.parentWidget = this.props.parentWidget ?? PageManager;

			/** @type {StatefulList|null} */
			this.stateFulListRef = null;
			this.floatingButtonPointerRef = null;
			this.markAsRemovedFiles = new Set();
			this.tabReadyEventEmitted = false;
			this.forcedGlobalSearch = false;

			this.breadcrumbs = Array.isArray(this.props.breadcrumbs) ? this.props.breadcrumbs : [];
			if (this.props.folderId)
			{
				this.breadcrumbs.push(this.props.folderId);
			}

			const { sortingType, isASC } = this.getInitialSorting();

			this.state = {
				loading: true,
				folderId: this.props.folderId ?? null,
				isASC,
				sortingType,
			};

			this.searchFilter = new FileGridFilter();

			this.search = new SearchLayout({
				layout: this.parentWidget,
				id: 'file-grid',
				cacheId: `disk:file-grid.${env.userId}`,
				disablePresets: true,
				presetId: this.searchFilter.getPresetId(),
				searchDataAction: 'diskmobile.Filter.getSearchBarPresets',
				searchDataActionParams: {},
				onSearch: this.onSearch,
				onCancel: this.onSearchCancel,
				getDefaultPresetId: () => this.searchFilter.getDefaultPreset(),
			});

			this.sorting = new FileGridSorting({ type: sortingType, isASC });

			this.state.folderRights = this.getInitialFolderRights();

			this.moreMenu = new FileGridMoreMenu(
				this.sorting.getType(),
				this.sorting.getIsASC(),
				{
					onSelectSorting: this.onSelectSorting,
					onToggleOrder: this.onToggleOrder,
					onCreateFolder: this.canUserUploadToFolder() ? this.onFloatingButtonLongClick : undefined,
					onOpenTrashcan: this.onOpenTrashcan,
				},
			);
			if (this.state.folderRights)
			{
				this.moreMenu.setCanCreateFolder(this.state.folderRights.canAdd);
			}
		}

		componentDidMount()
		{
			this.fetchStorage();
			this.unsubscribeFilesObserver = observeListChange(store, this.onVisibleFilesChange);
			if (this.shouldUseStoredSorting())
			{
				this.unsubscribeSettings = store.subscribe(this.syncSortingSettings);
			}
		}

		componentWillUnmount()
		{
			if (this.unsubscribeFilesObserver)
			{
				this.unsubscribeFilesObserver();
			}

			finalizePendingRemovals({
				relativeFolderId: this.getFolderId(),
				parentWidget: this.parentWidget,
			});

			if (this.moreMenu.unsubscribe)
			{
				this.moreMenu.unsubscribe();
			}

			if (this.unsubscribeSettings)
			{
				this.unsubscribeSettings();
			}
		}

		/**
		 * @protected
		 * @abstract
		 * @return {string}
		 */
		getId()
		{
			return '';
		}

		/**
		 * @protected
		 * @param {string} suffix
		 * @returns {string}
		 */
		getTestId(suffix)
		{
			const prefix = this.getId();

			return suffix ? `${prefix}_${suffix}` : prefix;
		}

		/**
		 * @protected
		 * @return {string}
		 */
		getCacheId()
		{
			const cacheId = `disk:file-grid.${this.getId()}.${env.userId}.${this.getFolderId()}`;
			const uniqueCode = this.getUniqueCode();

			return uniqueCode ? `${cacheId}.${uniqueCode}` : cacheId;
		}

		/**
		 * @protected
		 * @return {string|null}
		 */
		getUniqueCode()
		{
			const { uniqueCode } = this.props.context ?? {};

			return Type.isStringFilled(uniqueCode) ? uniqueCode : null;
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		isUnifiedLinkMode()
		{
			return this.getUniqueCode() !== null;
		}

		/**
		 * @protected
		 * @return {FolderRights}
		 */
		getInitialFolderRights()
		{
			if (this.isUnifiedLinkMode())
			{
				return this.props.context.rights ?? {};
			}

			return this.getFolderId() ? selectRightsById(store.getState(), this.getFolderId()) : {};
		}

		/**
		 * @abstract
		 */
		fetchStorage() {}

		/**
		 * @protected
		 * @param {DiskStorageResponse} response
		 * @param {boolean} cached
		 */
		onStorageLoaded(response, cached)
		{
			if (this.handleStorageLoadFailure(response, cached))
			{
				return;
			}

			this.storage = response.data.storage;
			dispatch(storagesUpserted([this.storage]));
			const currentFolderId = this.getFolderId() ?? response.data.storage.rootObjectId;
			const folderRights = isEmpty(this.state.folderRights) ? response.data.rootFolderRights : this.state.folderRights;

			if (folderRights)
			{
				this.moreMenu.setCanCreateFolder(folderRights.canAdd);
			}

			this.setState({
				loading: false,
				folderId: currentFolderId,
				folderRights,
			}, () => {
				if (!this.tabReadyEventEmitted)
				{
					this.tabReadyEventEmitted = true;
					BX.postComponentEvent('disk.tabs:onTabReady', [this.getId()], 'disk.tabs');
					this.onTabReady();
				}
			});
		}

		/**
		 * @protected
		 * @param {DiskStorageResponse} response
		 * @param {boolean} cached
		 * @return {boolean}
		 */
		handleStorageLoadFailure(response, cached)
		{
			if (response.errors.length > 0)
			{
				if (!cached)
				{
					Alert.alert(
						Loc.getMessage('M_DISK_STORAGE_LOAD_ERROR_TITLE'),
						Loc.getMessage('M_DISK_STORAGE_LOAD_ERROR_TEXT'),
						() => {
							this.props.onStorageLoadFailure?.(response, this);
						},
						Loc.getMessage('M_DISK_COMMON_ERROR_OK'),
					);
				}

				return true;
			}

			return false;
		}

		/**
		 * @protected
		 */
		onTabReady()
		{}

		/**
		 * @protected
		 * @returns {number|null}
		 */
		getFolderId()
		{
			return this.state.folderId;
		}

		/**
		 * @protected
		 * @returns {number|null}
		 */
		getStorageId()
		{
			return this.storage?.id || null;
		}

		/**
		 * @protected
		 * @returns {boolean}
		 */
		isLoading()
		{
			return this.state.loading;
		}

		/**
		 * @protected
		 * @returns {boolean}
		 */
		isReady()
		{
			return !this.isLoading();
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		isSearching()
		{
			return !this.searchFilter.isEmpty();
		}

		/**
		 * @protected
		 * @returns {boolean}
		 */
		isRootFolder()
		{
			const currentFolder = this.getFolderId();
			const storageRoot = this.storage?.rootObjectId;

			if (currentFolder && storageRoot)
			{
				return currentFolder === storageRoot;
			}

			return true;
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		isCollabFolder()
		{
			const folder = selectById(store.getState(), this.getFolderId());

			return (folder?.folderContextType === FolderContextType.COLLAB);
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		showFolders()
		{
			return true;
		}

		/**
		 * @protected
		 * @return {boolean} list shows children of getFolderId(), so row visibility can be reconciled by parentId
		 */
		shouldReconcileByParentId()
		{
			return true;
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		isShowFloatingButton()
		{
			if (this.isUnifiedLinkMode())
			{
				return this.state.folderRights?.canAdd === true;
			}

			return true;
		}

		/**
		 * @protected
		 * @return {boolean|undefined}
		 */
		isFloatingButtonAccent()
		{}

		/**
		 * @protected
		 * @param {object} options
		 * @param {string} options.description
		 * @param {function} [options.onHide]
		 * @param {number} [options.delay=0]
		 */
		displayFloatingButtonAhaMoment({ description, onHide, delay = 0 })
		{
			this.stateFulListRef?.displayFloatingButtonAhaMoment({
				description,
				testId: this.getTestId('floating-button-aha-moment'),
				onHide,
				delay,
			});
		}

		/**
		 * @public
		 * @param {number[]} itemIds
		 * @param {boolean} animated
		 * @param {boolean} blink
		 * @param {boolean} checkVisibility
		 * @return {Promise<void>}
		 */
		async scrollToFirstOf(itemIds, animated = true, blink = false, checkVisibility = true)
		{
			return this.stateFulListRef?.scrollToTopItem(itemIds, animated, blink, checkVisibility);
		}

		showStorageName()
		{
			return false;
		}

		shouldUseStoredSorting()
		{
			return true;
		}

		getInitialSorting()
		{
			if (!this.shouldUseStoredSorting())
			{
				return {
					sortingType: FileGridSorting.types.UPDATE_TIME,
					isASC: false,
				};
			}

			const state = store.getState();

			return {
				sortingType: selectSortingType(state),
				isASC: selectSortingOrder(state),
			};
		}

		/**
		 * @protected
		 */
		setSorting(sortingType)
		{
			if (
				this.shouldUseStoredSorting()
				&& this.state.sortingType !== sortingType
			)
			{
				dispatch(setSortingType(sortingType));
			}
		}

		/**
		 * @protected
		 */
		setOrder(isASC)
		{
			if (
				this.shouldUseStoredSorting()
				&& this.state.isASC !== isASC
			)
			{
				dispatch(setSortingOrder(isASC));
			}
		}

		syncSortingSettings = () => {
			const state = store.getState();
			const sortingType = selectSortingType(state);
			const isASC = selectSortingOrder(state);

			if (
				this.state.sortingType === sortingType
				&& this.state.isASC === isASC
			)
			{
				return;
			}

			this.sorting.setType(sortingType);
			this.sorting.setIsASC(isASC);
			this.moreMenu.setSelectedSorting(sortingType);
			this.moreMenu.setIsASC(isASC);

			this.setState({ sortingType, isASC }, this.reload);
		};

		getListActions()
		{
			return {
				loadItems: this.isUnifiedLinkMode()
					? 'diskmobile.Folder.getChildrenByUnifiedLink'
					: 'diskmobile.Folder.getChildren',
			};
		}

		getListActionParams()
		{
			if (this.isUnifiedLinkMode())
			{
				return {
					loadItems: {
						uniqueCode: this.getUniqueCode(),
						search: this.getSearchParams().searchString,
						sortingType: this.state.sortingType,
						order: {
							[this.state.sortingType]: this.state.isASC ? 'ASC' : 'DESC',
						},
						context: this.getRequestContext(),
						showRights: 'Y',
					},
				};
			}

			return {
				loadItems: {
					id: this.getFolderId(),
					search: this.getSearchParams().searchString,
					searchContext: this.getSearchContext(),
					sortingType: this.state.sortingType,
					order: {
						[this.state.sortingType]: this.state.isASC ? 'ASC' : 'DESC',
					},
					context: this.props.context || {
						storageId: this.getStorageId(),
					},
					showRights: 'Y',
				},
			};
		}

		/**
		 * @protected
		 * @return {{ storageId: number|null }}
		 */
		getRequestContext()
		{
			const { storageId } = this.props.context ?? {};

			return { storageId: storageId ?? this.getStorageId() };
		}

		/**
		 * @protected
		 * @return {{ type: string, entities: string[], folderId: number|null } | null}
		 */
		getSearchContext()
		{
			return null;
		}

		/**
		 * @protected
		 */
		forceGlobalSearch()
		{
			this.forcedGlobalSearch = true;

			this.forceReload();
		}

		render()
		{
			return Box(
				{
					backgroundColor: Color.bgPrimary,
					resizableByKeyboard: true,
				},
				View(
					{
						style: {
							flex: 1,
						},
					},
					this.isLoading() && this.renderLoadingScreen(),
					this.isReady() && this.renderList(),
					this.renderFloatingButtonPointer(),
				),
			);
		}

		renderLoadingScreen()
		{
			return new LoadingScreenComponent({
				showAirStyle: true,
			});
		}

		renderList()
		{
			return new StatefulList({
				testId: 'disk-list',
				getVoiceContext: () => ({
					module: 'disk',
					screen: 'disk.file.list',
					widgetCode: this.props.widgetCode,
					folderId: this.getFolderId(),
					storageId: this.getStorageId(),
					searchContext: this.getSearchContext(),
					filter: this.getSearchParams(),
					sorting: { field: this.state.sortingType, direction: this.state.isASC ? 'ASC' : 'DESC' },
				}),
				cacheName: this.getCacheId(),
				layout: this.parentWidget,
				typeGenerator: {
					generator: TypeGenerator.generators.bySelectedProperties,
					properties: [
						'name',
					],
					callbacks: {},
				},
				showAirStyle: true,
				menuButtons: this.getLayoutMenuButtons(),
				onPanListHandler: this.onPanList,
				onListReloaded: this.onListReloaded,
				ref: this.onListRef,
				sortingConfig: this.sorting.getSortingConfig(),
				itemType: ListItemType.FILE,
				itemFactory: ListItemsFactory,
				actions: this.getListActions(),
				actionParams: this.getListActionParams(),
				actionCallbacks: {
					loadItems: this.onItemsLoaded,
				},
				actionResponseAdapter: this.onListResponse,
				pull: {
					moduleId: 'disk',
					callback: this.onPullCallback,
					shouldReloadDynamically: true,
				},
				onBeforeItemsRender: this.onBeforeItemsRender,
				onBeforeItemsSetState: this.onBeforeItemsSetState,
				isShowFloatingButton: this.isShowFloatingButton(),
				isFloatingButtonAccent: this.isFloatingButtonAccent(),
				onFloatingButtonClick: this.onFloatingButtonClick,
				onFloatingButtonLongClick: this.onFloatingButtonLongClick,
				itemDetailOpenHandler: this.onItemPress,
				needInitMenu: true,
				getEmptyListComponent: this.getEmptyListComponent,
				spotlightIds: {
					fab: 'disk-fab',
				},
			});
		}

		renderFloatingButtonPointer()
		{
			return View(
				{
					style: {
						height: 1,
						width: 1,
						opacity: 0,
						position: 'absolute',
						bottom: 75,
						right: 52,
					},
					ref: (ref) => {
						this.floatingButtonPointerRef = ref;
					},
				},
			);
		}

		onSelectSorting = (sortingType) => {
			this.setSorting(sortingType);
		};

		onToggleOrder = (isASC) => {
			this.setOrder(isASC);
		};

		onOpenTrashcan = () => {
			qrauth.open({
				redirectUrl: this.getTrashWebUrl(),
				showHint: true,
				title: Loc.getMessage('M_DISK_FILE_GRID_TRASHCAN_TITLE'),
				layout: this.parentWidget,
				analyticsSection: 'files',
			}).catch((e) => console.error(e));
		};

		/**
		 * @protected
		 * @return {string}
		 */
		getTrashWebUrl()
		{
			return `${env.siteDir}${env.extranet ? 'contacts' : 'company'}/personal/user/${env.userId}/disk/trashcan/`;
		}

		onPanList = () => {
			this.search.close();
		};

		onListRef = (ref) => {
			if (ref)
			{
				this.stateFulListRef = ref;
			}
		};

		onSearch = ({ text, presetId }) => {
			this.searchFilter.setPresetId(presetId);
			this.searchFilter.setSearchString(text);

			this.setState({}, this.reload);
		};

		onSearchCancel = ({ text, presetId }) => {
			this.searchFilter.setPresetId(presetId);
			this.searchFilter.setSearchString(text);

			if (this.forcedGlobalSearch)
			{
				this.forcedGlobalSearch = false;

				this.forceReload();
			}
			else
			{
				this.setState({}, this.reload);
			}
		};

		getSearchParams()
		{
			return {
				presetId: this.searchFilter.getPresetId(),
				searchString: this.searchFilter.getSearchString(),
			};
		}

		getLayoutMenuButtons()
		{
			return [
				this.search.getSearchButton(),
				this.moreMenu.getMenuButton(),
			];
		}

		onListResponse = (response) => {
			if (this.isUnifiedLinkMode() && this.hasAccessDeniedError(response))
			{
				void this.showUnifiedLinkForbiddenToast();
			}

			return response;
		};

		/**
		 * @protected
		 * @return {Promise<void>}
		 */
		async showUnifiedLinkForbiddenToast()
		{
			const opener = await requireLazy('disk:opener/unified-link/opener', false);

			opener?.showUnifiedLinkForbiddenToast(this.parentWidget);
		}

		/**
		 * @protected
		 * @param {Object} response
		 * @return {boolean}
		 */
		hasAccessDeniedError(response)
		{
			const errors = response?.errors;

			return Array.isArray(errors) && errors.some(({ code }) => ACCESS_DENIED_ERROR_CODES.has(code));
		}

		onItemsLoaded = (responseData, context) => {
			const { items, users, storages, currentFolderRights, features } = responseData || {};
			const isCache = context === 'cache';

			const actions = [];

			if (!isCache)
			{
				// a portal option switched off must not keep working out of a stored response
				actions.push(setFeatures(features));
			}

			if (items && items.length > 0)
			{
				actions.push(isCache ? filesAddedFromServer(items) : filesUpsertedFromServer(items));
			}

			if (users && users.length > 0)
			{
				actions.push(isCache ? usersAdded(users) : usersUpserted(users));
			}

			if (storages && storages.length > 0)
			{
				actions.push(isCache ? storagesAdded(storages) : storagesUpserted(storages));
			}

			if (actions.length > 0)
			{
				dispatch(batchActions(actions));
			}

			if (
				!this.state?.folderRights
				|| (!isEmpty(currentFolderRights) && !isEqual(this.state.folderRights, currentFolderRights))
			)
			{
				this.setState({ folderRights: currentFolderRights });
				this.moreMenu.setCanCreateFolder(this.state.folderRights?.canAdd);
			}
		};

		getItemIds()
		{
			return (this.stateFulListRef?.getItems() ?? []).map((item) => item.id);
		}

		/**
		 * @protected
		 * @see disk/pull
		 * @return {string[]}
		 */
		getAllowedPullCommands()
		{
			return [
				DiskPull.Command.OBJECT_ADDED,
				DiskPull.Command.OBJECT_RENAMED,
				DiskPull.Command.CONTENT_UPDATED,
				DiskPull.Command.OBJECT_MARK_DELETED,
			];
		}

		/**
		 * @protected
		 * @return {array<function():Promise>}
		 */
		getPullCommandProcessors()
		{
			return [];
		}

		onPullCallback = (data) => {
			const commands = this.getAllowedPullCommands();

			const processors = [
				...this.getPullCommandProcessors(),
				createCommandExistsMiddleware(),
				createCommandAllowedMiddleware(commands),
				createResolveObjectIdMiddleware(),
				createResolveActionTypeMiddleware(),
				createAddedObjectRecipientsMiddleware(this.getFolderId(), this.getItemIds()),
			];

			if (this.getFolderId())
			{
				processors.push(createUpdateObjectsOnlyFromCurrentFolderMiddleware(this.getFolderId()));
			}
			else
			{
				processors.push(createUpdateObjectsOnlyFromCurrentStatefulListMiddleware(this.getItemIds()));
			}

			return processors.reduce((prev, process) => prev.then((message) => process(message)), Promise.resolve(data))
				.then((message) => {
					if (this.isUnifiedLinkMode())
					{
						return this.processUnifiedLinkPullMessage(message);
					}

					return this.buildPullListMessage(message);
				});
		};

		/**
		 * @protected
		 * @param {Object} message
		 * @return {Object}
		 */
		buildPullListMessage(message)
		{
			return buildListMessage(message);
		}

		/**
		 * @protected
		 * @param {Object} message
		 * @return {Promise<Object>}
		 */
		processUnifiedLinkPullMessage(message)
		{
			// the parent folder row is out of this mode: refreshing it is not worth a full list reload
			if (isParentFolderOnlyRecipient(message))
			{
				return Promise.reject(new Error('Unified link list ignores the parent folder update'));
			}

			const strategy = DiskPull.resolveUnifiedLinkPullStrategy(message.command);

			if (strategy === UnifiedLinkPullStrategy.RELOAD_LIST)
			{
				this.reload();

				return Promise.reject(new Error('Unified link list is reloaded instead of the added row request'));
			}

			if (strategy === UnifiedLinkPullStrategy.UPDATE_ROW)
			{
				return this.reloadUnifiedLinkRow(message.objectId);
			}

			return Promise.resolve(this.buildPullListMessage(message));
		}

		/**
		 * @protected
		 * @param {number} objectId
		 * @return {Promise<Object>}
		 */
		async reloadUnifiedLinkRow(objectId)
		{
			const { uniqueCode } = selectById(store.getState(), objectId) ?? {};

			if (!Type.isStringFilled(uniqueCode))
			{
				return Promise.reject(new Error('Unified link row has no own unique code - skip'));
			}

			const response = await getUnifiedLinkDataWithRights(uniqueCode).catch((error) => {
				console.error(error);

				return null;
			});

			const diskObject = response?.data?.diskObject;

			if (!diskObject)
			{
				return Promise.reject(new Error('Could not load the unified link row'));
			}

			dispatch(filesUpsertedFromServer([diskObject]));

			return Promise.reject(new Error('Unified link row is updated through the link data'));
		}

		onBeforeItemsSetState = (items, params) => {
			const fileEntities = selectEntities(store.getState());

			items.map((item) => {
				const preparedItem = item;
				if (typeof preparedItem.updateTime === 'string')
				{
					preparedItem.updateTime = (new Date(item.updateTime)).getTime() / 1000;
				}

				if (typeof preparedItem.createTime === 'string')
				{
					preparedItem.createTime = (new Date(item.createTime)).getTime() / 1000;
				}

				return preparedItem;
			});

			return items.filter(({ id }) => {
				const { isRemoved } = fileEntities[id] || {};

				return Type.isNil(isRemoved) || !isRemoved;
			});
		};

		onBeforeItemsRender = (items) => {
			const uniqueCode = this.getUniqueCode();

			return items.map((item, index) => ({
				...item,
				showBorder: index !== items.length - 1,
				order: {
					[this.state.sortingType]: this.state.isASC ? 'ASC' : 'DESC',
				},
				context: uniqueCode
					? { ...this.getRequestContext(), uniqueCode, rights: this.state.folderRights ?? {} }
					: this.getRequestContext(),
				parentWidget: this.parentWidget,
				showStorageName: this.showStorageName(),
				relativeFolderId: this.getFolderId(),
			}));
		};

		onItemPress = (id) => {
			const item = selectById(store.getState(), id);

			if (this.isUnifiedLinkMode())
			{
				return this.#openUnifiedLinkItem(item);
			}

			if (item.isFolder)
			{
				return this.#openFolder(item);
			}

			if (item.typeFile === FileType.FLIPCHART)
			{
				return this.#openBoard(item);
			}

			if (item.typeFile === FileType.IMAGE)
			{
				return this.#openImage(item);
			}

			return openNativeViewer({
				fileType: getNativeViewerMediaType(
					getMimeType(getExtension(item.name), item.name),
				),
				url: item.links.download,
				name: item.name,
			});
		};

		async #openBoard(item)
		{
			const { boardOpener } = await requireLazy('disk:opener/board');
			const { parentWidget } = this.props;

			return boardOpener({
				id: item.id,
				title: item.name,
				parentWidget,
				analytics: {
					moduleId: 'diskmobile',
				},
			});
		}

		#openImage(item)
		{
			return openNativeViewer({
				fileType: NativeViewerMediaTypes.IMAGE,
				url: item.links.download,
				name: item.name,
				images: this.getImagesForNativeViewer(item.id),
			});
		}

		getImagesForNativeViewer(defaultId)
		{
			const images = this.stateFulListRef?.getItems().filter((item) => item.typeFile === FileType.IMAGE);

			return images.map((image) => {
				return {
					url: image.links.download,
					default: image.id === defaultId,
				};
			});
		}

		onListReloaded = (pullToReload) => {
			if (!pullToReload)
			{
				this.markAsRemovedFiles?.clear();
			}
		};

		/**
		 * @param {FileReduxModel} folder
		 * @return {FolderScreenContext|undefined}
		 */
		#getChildScreenContext(folder)
		{
			if (!this.isUnifiedLinkMode())
			{
				return undefined;
			}

			return {
				storageId: this.getStorageId(),
				uniqueCode: folder.uniqueCode,
				rights: folder.rights ?? null,
			};
		}

		/**
		 * @param {FileReduxModel} item
		 */
		async #openUnifiedLinkItem(item)
		{
			if (this.#unifiedLinkOpenInProgress)
			{
				return null;
			}

			this.#unifiedLinkOpenInProgress = true;

			try
			{
				return await this.#requestUnifiedLinkItem(item);
			}
			finally
			{
				this.#unifiedLinkOpenInProgress = false;
			}
		}

		/**
		 * @param {FileReduxModel} item
		 */
		async #requestUnifiedLinkItem(item)
		{
			const opener = await this.#requireUnifiedLinkOpener();
			if (!opener)
			{
				return null;
			}

			if (!Type.isStringFilled(item.uniqueCode))
			{
				opener.showUnifiedLinkForbiddenToast(this.parentWidget);

				return null;
			}

			const openerProps = {
				uniqueCode: item.uniqueCode,
				parentWidget: this.parentWidget,
			};

			if (!item.isFolder)
			{
				return opener.unifiedOpener(openerProps).catch(() => null);
			}

			const folder = await opener.resolveUnifiedFolder(openerProps).catch(() => null);

			return folder ? this.#openFolder({ ...item, rights: folder.rights }) : null;
		}

		async #requireUnifiedLinkOpener()
		{
			const opener = await requireLazy('disk:opener/unified-link/opener', false);
			if (!opener)
			{
				showErrorToast({}, this.parentWidget);

				return null;
			}

			return opener;
		}

		/**
		 * @param {Object} folder
		 * @param {number} folder.id
		 * @param {string} folder.name
		 */
		async #openFolder(folder)
		{
			const { parentWidget, groupId, isCollabToolEnabled } = this.props;

			if (!parentWidget)
			{
				return null;
			}

			const widgetCode = `disk-folder-${Uuid.getV4()}`;
			const layoutWidget = await parentWidget.openWidget(
				'layout',
				{
					title: folder.name,
					code: widgetCode,
					onError: (console.error),
				},
			).catch(console.error);

			return layoutWidget.showComponent(
				new this.constructor({
					storageId: this.getStorageId(),
					folderId: folder.id,
					parentWidget: layoutWidget,
					widgetCode,
					breadcrumbs: [...this.breadcrumbs],
					groupId,
					isCollabToolEnabled,
					context: this.#getChildScreenContext(folder),
				}),
			);
		}

		/**
		 * @return {StatusBlock}
		 */
		getEmptyListComponent = () => {
			const { imageUri, title, description, buttons } = this.getEmptyListComponentProps();

			const imageParams = {
				resizeMode: 'contain',
				style: {
					width: 339,
					height: 162,
				},
				svg: { uri: imageUri },
			};

			return StatusBlock({
				title,
				description,
				buttons,
				emptyScreen: true,
				image: Image(imageParams),
				onRefresh: this.onEmptyScreenPullToRefresh,
				testId: this.getTestId('EmptyScreen'),
			});
		};

		/**
		 * @abstract
		 * @return {{ imageUri: string, title: string, description: string|undefined, buttons: []|undefined }}
		 */
		getEmptyListComponentProps = () => {};

		onEmptyScreenPullToRefresh = () => {
			this.reload();
		};

		onFloatingButtonClick = () => {
			if (this.ensureUserCanUploadToFolder())
			{
				this.openUploaderDialog();
			}
		};

		onFloatingButtonLongClick = () => {
			if (this.ensureUserCanUploadToFolder())
			{
				this.openCreateFolderDialog();
			}
		};

		canUserUploadToFolder()
		{
			if (this.isUnifiedLinkMode())
			{
				return this.state.folderRights?.canAdd === true;
			}

			const preventByCollaber = this.currentUserIsCollaber() && !this.isCollabFolder();
			const preventByPermissions = this.state.folderRights?.canAdd === false;
			const preventByCollabAvailability = this.props.isCollabToolEnabled === false;

			// eslint-disable-next-line sonarjs/prefer-single-boolean-return
			if (preventByCollaber || preventByPermissions)
			{
				return false;
			}

			// eslint-disable-next-line sonarjs/prefer-single-boolean-return
			if (this.isCollabFolder() && preventByCollabAvailability)
			{
				return false;
			}

			return true;
		}

		shouldWriteThroughUnifiedLink()
		{
			if (!this.isUnifiedLinkMode())
			{
				return false;
			}

			return this.state.folderRights?.canRename !== false;
		}

		getWriteUniqueCode()
		{
			return this.shouldWriteThroughUnifiedLink() ? this.getUniqueCode() : null;
		}

		ensureUserCanUploadToFolder()
		{
			if (!this.canUserUploadToFolder())
			{
				Haptics.notifyWarning();

				if (this.isUnifiedLinkMode())
				{
					void this.showUnifiedLinkForbiddenToast();

					return false;
				}

				showToast({
					message: Loc.getMessage('M_DISK_UPLOAD_IS_POSSIBLE_ONLY_TO_COLLAB_DIR'),
					iconName: Icon.FOLDER_SUCCESS.getIconName(),
				}, this.parentWidget);

				return false;
			}

			return true;
		}

		currentUserIsCollaber()
		{
			return env.isCollaber;
		}

		openCreateFolderDialog = () => {
			void CreateFolderDialog.open({
				parentFolderId: this.getFolderId(),
				uniqueCode: this.getWriteUniqueCode(),
				onCreate: () => {
					this.sendCreateFolderAnalytics();
					this.reload();
				},
			}, this.parentWidget);
		};

		openUploaderDialog = () => {
			DiskUploader.open({
				onCommit: (files) => {
					this.sendUploadFileAnalytics(files);
					this.reload();
				},
				folderId: this.getFolderId(),
				uniqueCode: this.getWriteUniqueCode(),
				storageId: this.getStorageId(),
				layoutWidget: this.parentWidget,
				extraItems: this.isUnifiedLinkMode()
					? []
					: [
						{
							id: 'board',
							name: Loc.getMessage('M_DISK_FILE_GRID_CREATE_BOARD_MENU_ITEM'),
						},
					],
				itemSelectedCallback: (id) => {
					if (id === 'board')
					{
						void createBoard({
							folderId: this.getFolderId(),
							parentWidget: this.parentWidget,
						});
					}
				},
			});
		};

		reload = () => {
			this.stateFulListRef?.reload();
		};

		forceReload = () => {
			const initialStateParams = {
				skipItems: true,
				force: true,
				actionParams: this.getListActionParams(),
				menuButtons: this.getLayoutMenuButtons(),
			};
			const loadItemsParams = {
				useCache: false,
			};

			this.stateFulListRef?.reload(initialStateParams, loadItemsParams);
		};

		onVisibleFilesChange = ({ moved, removed, added, created }) => {
			if (!this.stateFulListRef || this.stateFulListRef.isLoading())
			{
				// delay until list is loaded to prevent race-condition with addItems loading
				setTimeout(() => {
					this.onVisibleFilesChange({ moved, removed, added, created });
				}, 30);

				return;
			}

			const filterCurrentFolderFiles = (files) => files.filter(({ parentId }) => parentId === this.getFolderId());

			const filterFiles = (files) => files.filter(({ typeFile }) => {
				if (!this.showFolders())
				{
					return Boolean(typeFile);
				}

				return true;
			});

			if (removed.length > 0)
			{
				void this.removeFiles(removed);
			}

			if (added.length > 0)
			{
				void this.addOrRestoreFiles(filterCurrentFolderFiles(filterFiles(added)));
			}

			if (moved.length > 0)
			{
				const visibleMovedFiles = filterFiles(moved);
				if (this.isSearching() || !this.shouldReconcileByParentId())
				{
					const visibleSearchResultFiles = visibleMovedFiles.filter(
						({ id }) => this.stateFulListRef.hasItem(id),
					);

					void this.updateFiles(visibleSearchResultFiles);
				}
				else
				{
					const currentFolderFiles = filterCurrentFolderFiles(visibleMovedFiles);
					const otherFolderFiles = visibleMovedFiles.filter(({ parentId }) => parentId !== this.getFolderId());

					void this.removeFiles(otherFolderFiles);
					void this.addOrRestoreFiles(currentFolderFiles);
					void this.updateFiles(currentFolderFiles);
				}
			}

			if (created.length > 0)
			{
				void this.replaceFiles(created);
			}
		};

		removeFiles(files)
		{
			if (files.length > 0)
			{
				const removedIds = files.map(({ id }) => id);
				const markAsRemovedFilesIds = files.filter((file) => file.isRemoved).map(({ id }) => id);

				if (markAsRemovedFilesIds.length > 0)
				{
					markAsRemovedFilesIds.forEach((id) => this.markAsRemovedFiles.add(id));
				}

				return this.stateFulListRef.deleteItem(removedIds);
			}

			return Promise.resolve();
		}

		async addOrRestoreFiles(files)
		{
			const restoredFiles = [];
			const addedFiles = [];

			files.forEach((file) => {
				if (this.markAsRemovedFiles.has(file.id))
				{
					restoredFiles.push(file);
				}
				else if (!this.stateFulListRef.hasItem(file.id))
				{
					addedFiles.push(file);
				}
			});

			if (restoredFiles.length > 0)
			{
				await this.stateFulListRef.updateItemsData(restoredFiles);
			}

			if (addedFiles.length > 0)
			{
				await this.stateFulListRef.updateItemsData(addedFiles);
			}

			files.forEach(({ id }) => this.markAsRemovedFiles.delete(id));
		}

		updateFiles(moved)
		{
			return setTimeout(() => this.stateFulListRef.updateItemsData(moved), 500);
		}

		replaceFiles(created) {}

		sendCreateFolderAnalytics() {}

		sendUploadFileAnalytics(files) {}
	}

	module.exports = { BaseFileGrid };
});
