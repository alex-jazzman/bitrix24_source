/**
 * @module im/messenger/controller/navigation/folder-tabs-controller
 */
jn.define('im/messenger/controller/navigation/folder-tabs-controller', (require, exports, module) => {
	const { Type } = require('type');
	const { MemoryStorage } = require('native/memorystore');
	const { Icon } = require('ui-system/blocks/icon');
	const { NavigationTabId, NonSelectableNavigationTabId, NavigationTabByFolderCode, Analytics } = require('im/messenger/const');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { Loc } = require('im/messenger/loc');
	const { withTimeout } = require('im/messenger/lib/utils');
	const { NavigationHelper } = require('im/messenger/controller/navigation/helper');
	const { FolderListView } = require('im/messenger/controller/folder/list');
	const { isMutedFolder } = require('im/messenger/controller/recent/service/lib/folder-composition');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');

	const logger = getLoggerWithContext('navigation--folder-tabs-controller', 'FolderTabsController');
	const FOLDER_TABS_CONTROLLER_STORAGE_NAME = 'immobileFolderTabsController';
	const FOLDER_LIST_TAB_ADDED_STORAGE_KEY = 'folderListTabAdded';

	/**
	 * @class FolderTabsController
	 *
	 * Owns folder-tab specific logic in the global tabs widget. Subscribes to
	 * `folderModel/*` mutations and applies them to the supplied TabSwitcher
	 * (add / update / remove / move). Handles non-selectable folder-list tab tap.
	 */
	class FolderTabsController
	{
		/** @type {TabSwitcher} */
		#tabSwitcher = null;
		#folderModelSubscribed = false;
		#folderListTabAdded = false;
		#storage = new MemoryStorage(FOLDER_TABS_CONTROLLER_STORAGE_NAME);
		/** @type {Set<string>} */
		#personalFolderTabIds = new Set();
		/**
		 * Every tab the bar carries: the ones the server rendered and the ones the app added itself.
		 * The native widget crashes on an insert index past its last page instead of refusing it.
		 *
		 * @type {Set<string>}
		 */
		#barTabIds = new Set();
		/**
		 * The tabs this controller took off the bar itself, and the only ones it may put back. The
		 * server renders a tab for every folder that reaches the bar, the user's hiding included, and
		 * the native widget answers a second item under a known id with a duplicate, not a refusal.
		 *
		 * @type {Set<string>}
		 */
		#tabsTakenOffBar = new Set();
		/** @type {?RecentManager} */
		#recentManager = null;

		/**
		 * @param {TabSwitcher} tabSwitcher  global TabSwitcher from NavigationManager
		 * @param {RecentManager} [recentManager]  registry of the chat lists. Left out in the app and
		 *   asked of the locator at the call: it is registered after this controller is built.
		 */
		constructor(tabSwitcher, recentManager = null)
		{
			this.#tabSwitcher = tabSwitcher;
			this.#recentManager = recentManager;
		}

		/**
		 * Initial sync with the store: seed personal folder tabs already rendered
		 * by the widget, append the non-selectable '...'-tab and subscribe to the
		 * folder model.
		 *
		 * @return {Promise<void>}
		 */
		async init()
		{
			await this.#initFolderTabs();
			this.#subscribeFolderModel();
		}

		async handleFolderListTap()
		{
			const opened = await FolderListView.open();
			if (opened)
			{
				AnalyticsService.getInstance().sendOpenFolderList(Analytics.SubSection.folderList);
			}
		}

		/**
		 * The bar the server builds keeps the tab of a folder the user hid, and the widget answers a
		 * selection of a tab it no longer carries with nothing - availability alone cannot see that.
		 *
		 * @param {string} tabId
		 * @return {string}
		 */
		resolveVisibleTabId(tabId)
		{
			if (!this.#isTabOfHiddenFolder(tabId))
			{
				return tabId;
			}

			// Nothing left visible to offer: the request stands as it came.
			return this.#resolveTabToLeaveFor() ?? tabId;
		}

		/**
		 * Full teardown — unsubscribe from store mutations and clear trackers.
		 */
		destroy()
		{
			this.#unsubscribeFolderModel();
			this.#personalFolderTabIds.clear();
			this.#barTabIds.clear();
			this.#tabsTakenOffBar.clear();
			this.#folderListTabAdded = false;
		}

		async #initFolderTabs()
		{
			const folders = this.#getPersonalTabFolders();

			this.#seedBarTabIds();

			// Personal folder tabs are already rendered by the widget — backend
			// includes them in the initial payload (see ImMobile NavigationTab
			// Manager::buildSortedItems for FolderProvider folders). Seed the
			// trackers so subsequent mutations route through updateItem/moveItems
			// instead of producing native duplicates via addItems.
			//
			// Seeded with what the server drew and nothing more: the tab of the widget carries a
			// title and no mark of the notification rule (ImMobile NavigationTab Tab BaseRecent
			// getWidgetData). A seed built from the folder would claim the mark is on the screen
			// while it is not, and every later update carrying the same mark would be dropped as
			// a no-op against that claim - the mark would then not appear until the rule is taken
			// off and put back. The mark reaches the bar by the pass below, as an update.
			const items = folders.map((folder) => this.#createTabItem(String(folder.id), folder.title));
			logger.log('initFolderTabs seed personal folder tabs', items.map((item) => item.id));
			items.forEach((item) => this.#personalFolderTabIds.add(item.id));
			this.#tabSwitcher.seed(items);

			await this.#addFolderListTab();
			// The bar the server built still carries the folders the user hid, and the section it
			// opens on can be one of them. Where the person lands then is not decided here: the
			// departure of every hidden tab goes through the one rule of the feature - the general
			// list, and only a portal without it falls back to a section.
			await this.#removeTabsOfHiddenFolders();
			await this.#applyFolderTabMarks();
		}

		/**
		 * The marks of the notification rule the bar starts with. The server renders every tab
		 * without one, and the model of folders is filled before this controller subscribes to it,
		 * so the mutations that carry a mark to a tab have all happened already: a rule written
		 * before the app was closed would otherwise stay off the bar for the whole session.
		 *
		 * Only the marks travel here. The tabs are not reordered on purpose: the native reorder
		 * resets the active tab, and the person has just landed on it. Runs after the hidden tabs
		 * are off the bar, so that no tab about to leave is touched.
		 *
		 * @return {Promise<void>}
		 */
		async #applyFolderTabMarks()
		{
			for (const folder of this.#getTabFolders())
			{
				if (this.#isPersonalFolder(folder))
				{
					const tabId = String(folder.id);
					if (this.#personalFolderTabIds.has(tabId))
					{
						// One at a time: the switcher serialises its native calls.
						// eslint-disable-next-line no-await-in-loop
						await this.#tabSwitcher.updateItem(tabId, this.#createFolderTabItem(folder));
					}

					continue;
				}

				// eslint-disable-next-line no-await-in-loop
				await this.#updateSystemFolderTab(folder);
			}
		}

		/**
		 * ImMobile\NavigationTab\Manager::buildSortedItems drops only the sections the portal itself
		 * hides, so a folder the user hid would keep its tab for the whole session. Runs after the
		 * folder-list tab has taken its index, which is counted over the same server bar.
		 *
		 * @return {Promise<void>}
		 */
		async #removeTabsOfHiddenFolders()
		{
			const tabIds = this.#getHiddenTabFolders()
				.map((folder) => NavigationHelper.resolveTabIdForFolder(folder))
				.filter((tabId) => tabId !== null && this.#isTabStillOnBar(tabId))
			;

			for (const tabId of tabIds)
			{
				logger.log('removeTabsOfHiddenFolders remove tab of a folder hidden before the start', tabId);
				await this.#removeFolderTab(tabId);
			}
		}

		/**
		 * The server snapshot is the only evidence of the tabs the app never added itself, and the
		 * widget must not be asked to remove a tab it does not carry.
		 *
		 * @param {string} tabId
		 * @return {boolean}
		 */
		#isTabStillOnBar(tabId)
		{
			if (this.#tabsTakenOffBar.has(tabId))
			{
				return false;
			}

			return this.#barTabIds.has(tabId) || NavigationHelper.isTabAvailable(tabId);
		}

		async #addFolderListTab()
		{
			if (this.#isFolderListTabAdded())
			{
				this.#folderListTabAdded = true;
				logger.log('addFolderListTab skip existing tab');

				return;
			}

			// Native Android widget drops addItems calls without an explicit index; position after every
			// tab already rendered by the initial widget payload. The payload names every tab the server
			// considered, but only those it marked available are rendered
			// (ImMobile\NavigationTab\Manager::isRenderableTab), and an index past the last page crashes.
			const availableTabs = MessengerParams.get('AVAILABLE_TABS', {});
			const index = Object.values(availableTabs).filter(Boolean).length;

			await this.#tabSwitcher.addItems([{
				id: NonSelectableNavigationTabId.folderList,
				title: '',
				icon: Icon.MORE.getIconName(),
				selectable: false,
			}], index);

			this.#barTabIds.add(NonSelectableNavigationTabId.folderList);
			this.#folderListTabAdded = true;
			await this.#storage.set(FOLDER_LIST_TAB_ADDED_STORAGE_KEY, true);
		}

		/**
		 * The folder tabs of the initial widget payload. A hidden folder is missing from the visible
		 * list while the payload still carries its tab, so the count only ever understates the bar,
		 * and an index clamped inside an understated count is still valid.
		 *
		 * @return {void}
		 */
		#seedBarTabIds()
		{
			this.#getTabFolders().forEach((folder) => {
				const tabId = NavigationHelper.resolveTabIdForFolder(folder);
				if (tabId && NavigationHelper.isTabAvailable(tabId))
				{
					this.#barTabIds.add(tabId);

					if (!this.#isPersonalFolder(folder))
					{
						// The tab of a system folder is rendered by the server and the switcher holds no
						// record of one, so an update of it would be dropped as an update of a tab that is
						// not on the bar. Seeded without a visual state on purpose, the same way a personal
						// tab the app never drew is adopted: the state of such a tab is unknown, and
						// inventing one would make the first update look like a no-op.
						this.#tabSwitcher.seed([{ id: tabId }]);
					}
				}
			});
		}

		/**
		 * MemoryStorage is used because tabs.nestedWidgets() does not return
		 * the runtime-added "..." tab after reload().
		 * @return {boolean}
		 */
		#isFolderListTabAdded()
		{
			return this.#folderListTabAdded || this.#storage.getSync(FOLDER_LIST_TAB_ADDED_STORAGE_KEY) === true;
		}

		#subscribeFolderModel()
		{
			if (this.#folderModelSubscribed)
			{
				return;
			}

			serviceLocator.get('core').getStoreManager()
				.on('folderModel/add', this.#handleFolderAdded)
				.on('folderModel/delete', this.#handleFolderDeleted)
				.on('folderModel/sort', this.#handleFoldersSorted)
				.on('folderModel/update', this.#handleFolderUpdated)
				.on('folderModel/setState', this.#handleFoldersSetState)
			;

			this.#folderModelSubscribed = true;
		}

		#unsubscribeFolderModel()
		{
			if (!this.#folderModelSubscribed)
			{
				return;
			}

			serviceLocator.get('core').getStoreManager()
				.off('folderModel/add', this.#handleFolderAdded)
				.off('folderModel/delete', this.#handleFolderDeleted)
				.off('folderModel/sort', this.#handleFoldersSorted)
				.off('folderModel/update', this.#handleFolderUpdated)
				.off('folderModel/setState', this.#handleFoldersSetState)
			;

			this.#folderModelSubscribed = false;
		}

		#handleFolderAdded = ({ payload }) => {
			const folder = payload?.data?.folder;
			logger.log('handleFolderAdded payload', payload);

			if (!this.#isPersonalTabFolder(folder))
			{
				return;
			}

			void this.#addOrUpdateFolderTab(folder, payload?.actionName === 'add');
		};

		async #addOrUpdateFolderTab(folder, shouldSwitch)
		{
			const tabItem = this.#createFolderTabItem(folder);
			if (this.#personalFolderTabIds.has(tabItem.id))
			{
				logger.log('addOrUpdateFolderTab update existing tab', tabItem.id, tabItem);
				// Await — setActiveTab below uses a separate queue.
				await this.#tabSwitcher.updateItem(tabItem.id, tabItem);
			}
			else
			{
				const index = this.#getFolderTabInsertIndex(folder.id);
				logger.log('addOrUpdateFolderTab add tab', tabItem.id, {
					index,
					tabItem,
				});
				this.#trackTabAdded(tabItem.id);
				await this.#tabSwitcher.addItems([tabItem], index);
			}

			if (shouldSwitch)
			{
				logger.log('addOrUpdateFolderTab switch to created tab', tabItem.id);
				await this.#tabSwitcher.setActiveTab(tabItem.id);
			}
		}

		#handleFolderDeleted = ({ payload }) => {
			const id = payload?.data?.id;
			logger.log('handleFolderDeleted payload', payload);

			if (!Type.isNumber(id))
			{
				return;
			}

			const tabId = String(id);
			if (!this.#personalFolderTabIds.has(tabId))
			{
				return;
			}

			void this.#removeFolderTab(tabId);
		};

		/**
		 * @param {string} tabId
		 * @return {Promise<void>}
		 */
		async #removeFolderTab(tabId)
		{
			logger.log('removeFolderTab', tabId);
			this.#personalFolderTabIds.delete(tabId);
			this.#barTabIds.delete(tabId);
			this.#tabsTakenOffBar.add(tabId);
			await this.#switchAwayIfRemovingActiveTab(tabId);

			await this.#tabSwitcher.removeItems([tabId]);
			this.#destroyRecentListsOfTabs([tabId]);
		}

		/**
		 * One record of a tab leaving the bar: the two paths that take one off both go through it, so
		 * a later edit of either cannot leave a list behind under the id of a tab whose widget is
		 * gone. Such a list is what a tab returning under the same id gets woken up on instead of a
		 * new one being built.
		 *
		 * Asked only after the widget has let the items go: a removal that failed leaves the bar
		 * carrying the tabs, and the lists they draw into are still the right ones.
		 *
		 * @param {string[]} tabIds
		 * @return {void}
		 */
		#destroyRecentListsOfTabs(tabIds)
		{
			const recentManager = this.#recentManager ?? serviceLocator.get('recent-manager');

			recentManager?.destroyGlobalControllers(tabIds);
		}

		/**
		 * One record of a tab reaching the bar: the two paths that add one both go through it, so a
		 * later edit of either cannot leave the trackers disagreeing about the same tab.
		 *
		 * @param {string} tabId
		 * @return {void}
		 */
		#trackTabAdded(tabId)
		{
			this.#personalFolderTabIds.add(tabId);
			this.#trackBarTabAdded(tabId);
		}

		/**
		 * The part of the record every tab shares: a system tab stays out of #personalFolderTabIds,
		 * whose snapshot reconciliation would otherwise take it off as a personal folder that is gone.
		 *
		 * @param {string} tabId
		 * @return {void}
		 */
		#trackBarTabAdded(tabId)
		{
			this.#barTabIds.add(tabId);
			this.#tabsTakenOffBar.delete(tabId);
		}

		#handleFoldersSorted = ({ payload }) => {
			const sortedIds = payload?.data?.sortedIds;
			if (!Type.isArray(sortedIds))
			{
				return;
			}

			logger.log('handleFoldersSorted payload', payload);

			// Build moveItems for system + personal in tab-folder order. Native
			// widget applies positions to passed ids and keeps untouched tabs
			// (folderList) in their relative spots — they fall into the trailing
			// free positions.
			const items = this.#getTabFolders().map((folder, index) => ({
				id: NavigationHelper.resolveTabIdForFolder(folder),
				position: index,
			}));

			if (items.length > 0)
			{
				logger.log('handleFoldersSorted move items', items);
				void this.#reorderTabsKeepingActive(items);
			}
		};

		// Native `moveItems` resets the active tab — capture it first and
		// re-apply once the reorder is done so the user stays on the folder
		// they were viewing (e.g. after Save in `FolderListView`).
		async #reorderTabsKeepingActive(items)
		{
			const activeTabId = await this.#tabSwitcher.getActiveTab().catch(() => null);
			logger.log('reorderTabsKeepingActive', {
				activeTabId,
				items,
			});
			await this.#tabSwitcher.moveItems(items);
			if (activeTabId)
			{
				// activeTabId is either a system NavigationTabId or a folder-tab id.
				// If it's a folder-tab no longer in #personalFolderTabIds, a parallel
				// folderModel/delete handler has removed it between getActiveTab() and
				// setActiveTab(): fall back to the main tab so the user is never left
				// without an active tab.
				const isDeletedFolderTab = !NavigationTabId[activeTabId] && !this.#personalFolderTabIds.has(activeTabId);
				const restoredTabId = isDeletedFolderTab ? this.#resolveVisibleInitialTabId() : activeTabId;
				if (!restoredTabId)
				{
					logger.warn('reorderTabsKeepingActive: no tab to restore', activeTabId);

					return;
				}

				await this.#tabSwitcher.setActiveTab(restoredTabId);
			}
		}

		#handleFolderUpdated = ({ payload }) => {
			const id = payload?.data?.id;
			logger.log('handleFolderUpdated payload', payload);

			if (!Type.isNumber(id))
			{
				return;
			}

			const folder = serviceLocator.get('core').getStore().getters['folderModel/getById'](id);
			if (!this.#isBarFolder(folder))
			{
				const tabId = this.#resolveTabToRemove(folder, id);
				if (tabId)
				{
					logger.log('handleFolderUpdated remove tab of a folder that left the bar', id, folder);
					void this.#removeFolderTab(tabId);
				}

				return;
			}

			if (!this.#isPersonalFolder(folder))
			{
				void this.#updateSystemFolderTab(folder);

				return;
			}

			const tabId = String(id);
			if (!this.#personalFolderTabIds.has(tabId) && !this.#tabsTakenOffBar.has(tabId))
			{
				// The controller started before the model carried this folder, so the tab the server
				// rendered is tracked nowhere. Adopting it keeps the add path from asking for a second
				// item under an id the bar already has, which it answers with a duplicate. Seeded
				// without a visual state on purpose: the state of a tab the app never drew is unknown,
				// and seeding the new one would make the update below look like a no-op.
				logger.log('handleFolderUpdated adopt the tab the server rendered', id, folder);
				this.#tabSwitcher.seed([{ id: tabId }]);
				this.#trackTabAdded(tabId);
			}

			logger.log('handleFolderUpdated add or update tab', id, folder);
			// A folder coming back from hidden needs its tab added rather than updated, because hiding
			// took the tab off the bar. The shared path tells the two apart by the tracker.
			void this.#addOrUpdateFolderTab(folder, false);
		};

		#handleFoldersSetState = () => {
			logger.log('handleFoldersSetState reconcile');
			void this.#reconcileFolderTabs();
		};

		async #reconcileFolderTabs()
		{
			// The widget is built before the folder model is filled, so this snapshot may be the first
			// one, with the server tabs of hidden folders still on the bar.
			await this.#removeTabsOfHiddenFolders();

			const folders = this.#getPersonalTabFolders();
			const nextIds = new Set(folders.map((folder) => String(folder.id)));
			const idsToRemove = [...this.#personalFolderTabIds].filter((id) => !nextIds.has(id));
			logger.log('reconcileFolderTabs', {
				currentIds: [...this.#personalFolderTabIds],
				nextIds: [...nextIds],
				idsToRemove,
			});

			if (idsToRemove.length > 0)
			{
				const activeTab = await this.#tabSwitcher.getActiveTab().catch(() => null);
				if (activeTab && idsToRemove.includes(activeTab))
				{
					await this.#switchAwayIfRemovingActiveTab(activeTab);
				}

				logger.log('reconcileFolderTabs remove items', idsToRemove);
				idsToRemove.forEach((id) => {
					this.#personalFolderTabIds.delete(id);
					this.#barTabIds.delete(id);
					this.#tabsTakenOffBar.add(id);
				});
				await this.#tabSwitcher.removeItems(idsToRemove);
				this.#destroyRecentListsOfTabs(idsToRemove);
			}

			for (const folder of folders)
			{
				const item = this.#createFolderTabItem(folder);
				if (this.#personalFolderTabIds.has(item.id))
				{
					logger.log('reconcileFolderTabs update item', item.id, item);
					await this.#tabSwitcher.updateItem(item.id, item);
					continue;
				}

				const index = this.#getFolderTabInsertIndex(folder.id);
				logger.log('reconcileFolderTabs add item', item.id, item);
				this.#trackTabAdded(item.id);
				await this.#tabSwitcher.addItems([item], index);
			}

			for (const folder of this.#getTabFolders())
			{
				if (!this.#isPersonalFolder(folder))
				{
					// One at a time: the insert index of a tab is counted over the bar the previous one left.
					// eslint-disable-next-line no-await-in-loop
					await this.#updateSystemFolderTab(folder);
				}
			}

			const items = this.#getPersonalFolderIds()
				.map((id) => ({
					id: String(id),
					position: this.#getFolderTabPosition(id),
				}))
			;

			if (items.length > 0)
			{
				logger.log('reconcileFolderTabs move items', items);
				await this.#tabSwitcher.moveItems(items);
			}
		}

		/**
		 * @param {string} tabId
		 * @return {Promise<void>}
		 */
		async #switchAwayIfRemovingActiveTab(tabId)
		{
			const activeTab = await this.#tabSwitcher.getActiveTab().catch(() => null);
			if (activeTab !== tabId)
			{
				return;
			}

			const targetTabId = this.#resolveTabToLeaveFor();
			if (!targetTabId)
			{
				logger.warn('switchAwayIfRemovingActiveTab: no tab to switch to', tabId);

				return;
			}

			logger.log('active folder tab will be removed, switch away first', tabId, targetTabId);
			const selectionResult = await this.#tabSwitcher.setActiveTab(targetTabId);
			if (selectionResult?.isSuccess?.() === false)
			{
				logger.warn('switchAwayIfRemovingActiveTab failed', selectionResult.getError?.());

				return;
			}

			// setActiveTab() only schedules native selection. Wait for onTabSelected
			// before removing the old tab, otherwise native may select the shifted next tab.
			await withTimeout(this.#tabSwitcher.getActiveTab(), 2000)
				.then((nextActiveTab) => {
					if (nextActiveTab !== targetTabId)
					{
						logger.warn('switchAwayIfRemovingActiveTab selected unexpected tab', {
							expected: targetTabId,
							actual: nextActiveTab,
							removed: tabId,
						});
					}
				})
				.catch((error) => {
					logger.warn('switchAwayIfRemovingActiveTab selection timed out', error);
				})
			;
		}

		/**
		 * An update of a system folder reaches its tab. The two kinds of folder differ in what may be
		 * sent: the widget of a system tab is registered by the server under the code of the folder,
		 * while the description #createFolderTabItem builds names a widget by the folder id, so
		 * rebuilding one here would address a widget that does not exist. The changed field alone is
		 * enough - TabSwitcher.updateItem merges it into the snapshot it holds for that tab.
		 *
		 * @param {FolderModelState} folder
		 * @return {Promise<void>}
		 */
		async #updateSystemFolderTab(folder)
		{
			const tabId = NavigationHelper.resolveTabIdForFolder(folder);
			if (!tabId)
			{
				return;
			}

			if (this.#tabsTakenOffBar.has(tabId))
			{
				await this.#restoreSystemFolderTab(folder);

				return;
			}

			if (!this.#barTabIds.has(tabId))
			{
				// The folder reached the model after the bar was read, so its tab is tracked nowhere
				// although the server drew it. Adopting it is what makes the update below travel.
				this.#tabSwitcher.seed([{ id: tabId }]);
				this.#trackBarTabAdded(tabId);
			}

			await this.#tabSwitcher.updateItem(tabId, { icon: this.#resolveFolderTabIcon(folder) });
		}

		/**
		 * A system tab the app took off the bar itself goes back the way a personal one does. A tab
		 * the server rendered is still on the bar and is left alone: a second item under its id would
		 * be a duplicate.
		 *
		 * @param {FolderModelState} folder
		 * @return {Promise<void>}
		 */
		async #restoreSystemFolderTab(folder)
		{
			const tabId = NavigationHelper.resolveTabIdForFolder(folder);
			if (!tabId || !this.#tabsTakenOffBar.has(tabId))
			{
				return;
			}

			const index = this.#getFolderTabInsertIndex(folder.id);
			logger.log('restoreSystemFolderTab add tab', tabId, { index });
			this.#trackBarTabAdded(tabId);
			const item = this.#createTabItem(
				tabId,
				this.#getSystemTabTitle(tabId, folder),
				this.#resolveFolderTabIcon(folder),
			);
			await this.#tabSwitcher.addItems([item], index);
		}

		/**
		 * The title the server sent for the tab, the same bundle the forward selector reads its tabs
		 * from; the folder title only when the bundle has none.
		 *
		 * @param {string} tabId
		 * @param {FolderModelState} folder
		 * @return {string}
		 */
		#getSystemTabTitle(tabId, folder)
		{
			return Loc.getNavigationTabTitle(tabId) || folder.title;
		}

		#createFolderTabItem(folder)
		{
			return this.#createTabItem(String(folder.id), folder.title, this.#resolveFolderTabIcon(folder));
		}

		/**
		 * The mark of the notification rule on the tab of a folder. An empty name is what takes the
		 * mark away: the element of a tab carries the name of its icon and nothing else, so a folder
		 * whose rule was lifted has to say so rather than leave the field out.
		 *
		 * @param {FolderModelState} folder
		 * @return {string}
		 */
		#resolveFolderTabIcon(folder)
		{
			return isMutedFolder(folder) ? Icon.NOTIFICATION_OFF.getIconName() : '';
		}

		/**
		 * Mirrors ImMobile\NavigationTab\Tab\BaseRecent::getWidgetData() of a tab that is not
		 * preloaded — JN tabs-widget registers a nested layout by widget.code; without it
		 * widget.nestedWidgets()[id] = null and `RecentManager.initControllerForWidget` starts
		 * services without ui.
		 *
		 * @param {string} id
		 * @param {string} title
		 * @param {string} [icon] name of the mark of the notification rule, empty when there is none
		 * @return {FolderTabItem}
		 */
		#createTabItem(id, title, icon = '')
		{
			return {
				id,
				title,
				icon,
				selectable: true,
				widget: {
					name: 'chat.recent',
					code: id,
					settings: {
						useSearch: true,
						preload: false,
						titleParams: {
							useLargeTitleMode: true,
							text: title,
						},
						objectName: id,
					},
				},
				spotlightId: `tab-${id}`,
			};
		}

		#isPersonalFolder(folder)
		{
			return folder?.type === 'personal' && Type.isNumber(folder.id);
		}

		#getFolderTabPosition(folderId)
		{
			const position = this.#getTabFolders().findIndex((folder) => folder.id === folderId);

			return Math.max(position, 0);
		}

		/**
		 * The model keeps a slot for a folder whose tab left the bar, and the widget crashes on an
		 * index past its last page, so the model position is clamped to the bar. The order itself is
		 * applied by moveItems, which addresses tabs by id.
		 *
		 * @param {number} folderId
		 * @return {number}
		 */
		#getFolderTabInsertIndex(folderId)
		{
			return Math.min(this.#getFolderTabPosition(folderId), this.#barTabIds.size);
		}

		/**
		 * Folders that become tabs on the bar, in bar order: personal ones plus
		 * system ones with a tab id known to the app. Member folders of the composite
		 * 'all' folder (chat, channel, tasksTaskRoot) stay in folderModel, the section
		 * resolver reads their recentSection, but they never reach the bar: backend drops
		 * them in ImMobile\NavigationTab\Manager::buildSortedItems. Counting positions
		 * over the whole model would shift every folder tab by the member folder count.
		 *
		 * @return {Array<FolderModelState>}
		 */
		#getTabFolders()
		{
			return serviceLocator.get('core').getStore().getters['folderModel/getVisibleList']()
				.filter((folder) => this.#isTabFolder(folder))
			;
		}

		/**
		 * Folders the user hid that the bar knows a tab for. The visibility is asked of the same
		 * getter the folder list screen reads, so the bar and the screen cannot drift apart on it.
		 *
		 * @return {Array<FolderModelState>}
		 */
		#getHiddenTabFolders()
		{
			return serviceLocator.get('core').getStore().getters['folderModel/getHiddenList']()
				.filter((folder) => this.#isTabFolder(folder))
			;
		}

		/**
		 * Whether the app knows a tab id for the folder. Visibility is decided separately, by
		 * folderModel/getVisibleList.
		 *
		 * @param {?FolderModelState} folder
		 * @return {boolean}
		 */
		#isTabFolder(folder)
		{
			return NavigationHelper.resolveTabIdForFolder(folder) !== null;
		}

		/**
		 * The single rule of what the bar carries: a folder the bar has no position for has no tab
		 * either, so the positions and the lifecycle of the tabs ask one and the same list.
		 *
		 * @param {?FolderModelState} folder
		 * @return {boolean}
		 */
		#isBarFolder(folder)
		{
			return Type.isNumber(folder?.id)
				&& this.#getTabFolders().some((tabFolder) => tabFolder.id === folder.id)
			;
		}

		/**
		 * @param {?FolderModelState} folder
		 * @return {boolean}
		 */
		#isPersonalTabFolder(folder)
		{
			return this.#isPersonalFolder(folder) && this.#isBarFolder(folder);
		}

		/**
		 * The tab to take off the bar for a folder that has just left it, or null when the bar does not
		 * carry one. A personal tab is added by the app and kept in #personalFolderTabIds, a system
		 * one is seeded by the server and tracked nowhere, so for it the id resolved from the folder
		 * code is the only evidence there is.
		 *
		 * @param {?FolderModelState} folder
		 * @param {number} folderId id from the mutation, the folder itself may already be gone
		 * @return {?string}
		 */
		#resolveTabToRemove(folder, folderId)
		{
			if (folder?.type === 'system')
			{
				// A section the portal itself does not show never had a tab to take away, and the only
				// other reason a system folder leaves the bar is the user hiding it.
				if (folder.hiddenBySystem === true)
				{
					return null;
				}

				// A hide reaches the model twice, with the answer of the save and with the realtime event,
				// and the Android widget never answers a removal of a tab it no longer carries.
				const tabId = NavigationHelper.resolveTabIdForFolder(folder);

				return tabId !== null && this.#isTabStillOnBar(tabId) ? tabId : null;
			}

			const tabId = String(folderId);

			return this.#personalFolderTabIds.has(tabId) ? tabId : null;
		}

		/**
		 * Where the user is taken when the tab under them leaves the bar: the general list, and on a
		 * portal without such a tab - the first section they left visible.
		 *
		 * The general list keeps the chats of a hidden section only while a source of its own feeds
		 * them in: the server lets open lines go together with their chats, and that is expected.
		 *
		 * @return {?string}
		 */
		#resolveTabToLeaveFor()
		{
			const allTabId = NavigationTabByFolderCode.all;
			if (allTabId && NavigationHelper.isTabAvailable(allTabId))
			{
				return allTabId;
			}

			return this.#resolveVisibleInitialTabId();
		}

		/**
		 * The section the app opens on, with the folders the user hid taken out of the answer.
		 * NavigationHelper knows the bar the server built and nothing else, and that bar carries a
		 * tab for every folder that reaches it, the hidden ones included - so its answer alone can
		 * name a tab the app is about to take off.
		 *
		 * @return {?string}
		 */
		#resolveVisibleInitialTabId()
		{
			const hiddenTabIds = this.#getHiddenTabIds();

			return NavigationHelper.resolveInitialTabId((tabId) => !hiddenTabIds.has(tabId));
		}

		/**
		 * @param {string} tabId
		 * @return {boolean}
		 */
		#isTabOfHiddenFolder(tabId)
		{
			return this.#getHiddenTabIds().has(tabId);
		}

		/**
		 * The tabs of the folders the user hid, by the id each of those folders resolves to.
		 *
		 * @return {Set<string>}
		 */
		#getHiddenTabIds()
		{
			return new Set(
				this.#getHiddenTabFolders()
					.map((folder) => NavigationHelper.resolveTabIdForFolder(folder))
					.filter(Boolean),
			);
		}

		/**
		 * Personal folders that reach the bar, in bar order.
		 *
		 * @return {Array<FolderModelState>}
		 */
		#getPersonalTabFolders()
		{
			return this.#getTabFolders().filter((folder) => this.#isPersonalFolder(folder));
		}

		#getPersonalFolderIds()
		{
			return this.#getPersonalTabFolders().map((folder) => folder.id);
		}
	}

	module.exports = { FolderTabsController };
});
