/**
 * @module im/messenger/controller/recent/service/lib/folder-composition
 */
jn.define('im/messenger/controller/recent/service/lib/folder-composition', (require, exports, module) => {
	const { Type } = require('type');
	const {
		NavigationTabByFolderCode,
		RecentTabByNavigationTab,
		UnmutableFolderCodes,
	} = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');

	// Folders the general list carries no source of (AllFolder::getDefaultDefinition), so the notice of
	// a hide must promise no chats there; the server sends no such flag, and new ones go here.
	const FOLDER_CODES_WITHOUT_OWN_SOURCE = Object.freeze(['lines', 'openChannel']);

	/**
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const isPersonalFolder = (folder) => folder?.type === 'personal';

	/**
	 * A composite folder is the one with a non-empty source list, the same criterion the tab badge uses.
	 *
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const isCompositeFolder = (folder) => Type.isArrayFilled(folder?.sourceFolders);

	/**
	 * Two kinds of folder have a settings screen behind them: a composite one opens the composition
	 * settings, a personal one its own edit form. Every other folder has no entry to offer, so this
	 * is the union both the card of the folder list and the action menu of a tab ask about.
	 *
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const hasFolderSettingsEntry = (folder) => isCompositeFolder(folder) || isPersonalFolder(folder);

	/**
	 * Whether the folder may be taken out of the navigation. Only the server knows: the rule stands
	 * over the sources of the general list, which the app keeps no registry of. A missing field is a
	 * refusal, and it is missing for a folder restored from the local database, which never stores it.
	 *
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const canHideFolder = (folder) => folder?.canHide === true;

	/**
	 * Whether the chats of the folder reach the general list once it is hidden: hiding turns the source
	 * of the folder back on there. The navigation map holds every folder code this client knows, so a
	 * folder outside it - one of a newer server - is promised nothing instead of chats it may not have.
	 *
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const hasOwnSourceInAll = (folder) => Object.hasOwn(NavigationTabByFolderCode, folder?.code)
		&& !FOLDER_CODES_WITHOUT_OWN_SOURCE.includes(folder.code)
	;

	/**
	 * Whether the folder is offered the item that switches its notification rule. The whole gate
	 * stands here and not in the two menus that ask it: the item lives in both the action menu of a
	 * tab and the card of the folder list, and a rule written twice is a rule that drifts apart.
	 *
	 * Left out are the folders the server refuses a rule: the general list, whose rule would be the
	 * mute of the whole messenger that lives in the settings instead, and the open-channel showcase,
	 * which lists no section of the recent list for a rule to cover.
	 *
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const canMuteFolder = (folder) => Feature.isFolderMuteAvailable
		&& Type.isNumber(folder?.id)
		&& !isCompositeFolder(folder)
		&& !UnmutableFolderCodes.includes(folder.code)
	;

	/**
	 * Whether the folder stands under a notification rule. A folder that told nothing sounds - an
	 * old snapshot of the local database, a portal with the feature off - and so does the folder
	 * that may take no rule at all, whatever it told: the same gate decides the item of the menu
	 * and the mark of the folder, so the two can never disagree about one folder.
	 *
	 * @param {?FolderModelState} folder
	 * @return {boolean}
	 */
	const isMutedFolder = (folder) => canMuteFolder(folder) && folder.isMuted === true;

	/**
	 * Resolves a navigation tab into the set of recent sections its list is made of.
	 * Single entry point for both single-section tabs and folders.
	 */
	class FolderComposition
	{
		/**
		 * A system folder tab is identified by the tab id of its code, a personal one by the
		 * folder id, so both forms are resolved here.
		 *
		 * @param {string} tabId
		 * @return {?FolderModelState}
		 */
		static getFolderByTabId(tabId)
		{
			const store = serviceLocator.get('core').getStore();
			const folderId = Number(tabId);
			if (Number.isInteger(folderId))
			{
				return store.getters['folderModel/getById'](folderId);
			}

			const systemFolder = store.getters['folderModel/getList']()
				.find((folder) => folder.type === 'system' && NavigationTabByFolderCode[folder.code] === tabId)
			;

			if (systemFolder)
			{
				return systemFolder;
			}

			return null;
		}

		/**
		 * @param {string} tabId
		 * @return {Set<string>}
		 */
		static getSectionsByTabId(tabId)
		{
			const singleSection = RecentTabByNavigationTab[tabId];
			if (singleSection !== undefined)
			{
				return new Set([singleSection]);
			}

			const folder = FolderComposition.getFolderByTabId(tabId);
			if (!folder)
			{
				return new Set();
			}

			if (isCompositeFolder(folder))
			{
				return serviceLocator.get('core').getStore().getters['folderModel/getSourceSections'](folder.id);
			}

			if (folder.recentSection)
			{
				return new Set([folder.recentSection]);
			}

			return new Set();
		}
	}

	module.exports = {
		FolderComposition,
		canHideFolder,
		canMuteFolder,
		hasFolderSettingsEntry,
		hasOwnSourceInAll,
		isCompositeFolder,
		isMutedFolder,
		isPersonalFolder,
	};
});
