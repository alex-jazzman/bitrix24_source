/**
 * @module im/messenger/controller/navigation/helper
 */
jn.define('im/messenger/controller/navigation/helper', (require, exports, module) => {
	const { Type } = require('type');
	const { NavigationTabByFolderCode } = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');

	/**
	 * @class NavigationHelper
	 */
	class NavigationHelper
	{
		static isTabAvailable(tabId)
		{
			const availableTabs = MessengerParams.get('AVAILABLE_TABS', {});

			return Boolean(availableTabs[tabId]);
		}

		static isTabIdCorrect(tabId)
		{
			const availableTabs = MessengerParams.get('AVAILABLE_TABS', {});

			return tabId in availableTabs;
		}

		/**
		 * The tab the bar carries for the folder, or null when the app knows none: a member folder
		 * of the general list has a code no tab is named after and is left alone. One rule for the
		 * model of the app and for the folder snapshot of the server, which carry the same fields.
		 *
		 * @param {?FolderModelState|?object} folder
		 * @return {?string}
		 */
		static resolveTabIdForFolder(folder)
		{
			if (folder?.type === 'personal')
			{
				return Type.isNumber(folder.id) ? String(folder.id) : null;
			}

			if (folder?.type === 'system')
			{
				return NavigationTabByFolderCode[folder.code] || null;
			}

			return null;
		}

		/**
		 * The tabs the server marked available, in the order the bar stands in.
		 *
		 * AVAILABLE_TABS cannot answer this on its own: it reaches the app as a dictionary, and the
		 * order of the server array does not survive the trip. Read off a live portal, the first key
		 * of the dictionary was the LAST section of the bar; and the id of a personal folder tab is a
		 * number in a string, which JavaScript enumerates ahead of every section whatever the server
		 * sent. The order is therefore taken from the folder snapshot of the same response, which is
		 * a list built from the very collection the bar was built from.
		 *
		 * The snapshot is trusted only when it names every available tab. A portal served by a preset
		 * of sections sends no folders at all, and there the dictionary is all there is.
		 *
		 * @return {Array<string>}
		 */
		static getOrderedAvailableTabIds()
		{
			const availableTabs = MessengerParams.get('AVAILABLE_TABS', {});
			const availableIds = Object.keys(availableTabs).filter((tabId) => availableTabs[tabId]);

			const folderList = MessengerParams.get('STARTUP_FOLDER_LIST', []);
			if (!Type.isArrayFilled(folderList))
			{
				return availableIds;
			}

			const orderedIds = [];
			folderList.forEach((folder) => {
				const tabId = NavigationHelper.resolveTabIdForFolder(folder);
				if (tabId !== null && availableTabs[tabId] && !orderedIds.includes(tabId))
				{
					orderedIds.push(tabId);
				}
			});

			return orderedIds.length === availableIds.length ? orderedIds : availableIds;
		}

		/**
		 * The tab to fall back to when the wanted one is gone or unknown: the first
		 * tab of the bar the server marked as available. The only place this rule lives:
		 * a literal tab id is never correct, since which tabs exist depends on the portal.
		 *
		 * @param {?function(string): boolean} [isAccepted] a rule of the caller on top of the
		 *   availability the server sent, e.g. the visibility the user chose for the folder behind
		 *   the tab, which the server bar knows nothing about
		 * @return {string|null} null when no tab is available; the caller decides what to do
		 */
		static resolveFallbackTabId(isAccepted = null)
		{
			const tabId = NavigationHelper.getOrderedAvailableTabIds()
				.find((id) => !isAccepted || isAccepted(id))
			;

			return tabId ?? null;
		}

		/**
		 * The tab to open on start: the one the server computed, or the fallback when
		 * that value is empty or points at a tab the widget does not render.
		 *
		 * @param {?function(string): boolean} [isAccepted] see resolveFallbackTabId
		 * @return {string|null}
		 */
		static resolveInitialTabId(isAccepted = null)
		{
			const firstTabId = MessengerParams.get('FIRST_TAB_ID', '');
			if (NavigationHelper.isTabAvailable(firstTabId) && (!isAccepted || isAccepted(firstTabId)))
			{
				return firstTabId;
			}

			return NavigationHelper.resolveFallbackTabId(isAccepted);
		}

		/**
		 * @return {Promise<boolean>}
		 */
		static async isMessengerTabActive()
		{
			const navigationContext = await PageManager.getNavigator().getNavigationContext();

			if (Type.isBoolean(navigationContext.isTabActive))
			{
				return navigationContext.isTabActive;
			}

			return PageManager.getNavigator().isActiveTab();
		}

		static async makeMessengerTabActive()
		{
			const isTabActive = await NavigationHelper.isMessengerTabActive();
			if (!isTabActive)
			{
				await PageManager.getNavigator().makeTabActive();
			}
		}

		/**
		 * Whether the messenger tabs widget is currently covered by another
		 * widget on top (dialog, folder list, settings, bottom sheet etc.) —
		 * i.e. the user does not see the tabs widget right now. Useful to
		 * skip analytics for tab changes that happen in background.
		 *
		 * @return {Promise<boolean>}
		 */
		static async isMessengerTabsCovered()
		{
			try
			{
				const context = await PageManager.getNavigator().getNavigationContext();

				return NavigationHelper.#hasLayoutOverTabs(context);
			}
			catch (error)
			{
				return false;
			}
		}

		/**
		 * Whether anything at all stands over the messenger tabs: a widget pushed onto them,
		 * as isMessengerTabsCovered() sees it, or a modal stack presented over them, which
		 * only presentedItem of the navigation context reports. Useful to hold back a popup
		 * that would otherwise be drawn over somebody else's screen.
		 *
		 * @return {Promise<boolean>}
		 */
		static async isSomethingOverMessengerTabs()
		{
			try
			{
				const context = await PageManager.getNavigator().getNavigationContext();

				return NavigationHelper.#hasLayoutOverTabs(context) || Boolean(context.presentedItem);
			}
			catch (error)
			{
				return false;
			}
		}

		/**
		 * Children of the navigation context always start with the base tabs
		 * widget; any additional `layout` widget in the same context means
		 * something is on top.
		 *
		 * @param {object} context
		 * @return {boolean}
		 */
		static #hasLayoutOverTabs(context)
		{
			return Type.isArrayFilled(context.children)
				&& context.children.some((child) => child?.name === 'layout');
		}
	}

	module.exports = { NavigationHelper };
});
