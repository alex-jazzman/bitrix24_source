/**
 * @module im/messenger/controller/recent/config/src/lib/folder-scope
 */
jn.define('im/messenger/controller/recent/config/src/lib/folder-scope', (require, exports, module) => {
	const { Type } = require('type');
	const { FolderComposition } = require('im/messenger/controller/recent/service/lib/folder-composition');

	const FolderServerLoadExtension = 'im/messenger/controller/recent/service/server-load/folder';

	/**
	 * The folder a tab shows, or undefined when the layout of folders has none for it. A tab is
	 * registered by its code while the folder arrives with the folder list, so the answer is read
	 * from the store at the moment the tab builds its services, not when this module is loaded.
	 *
	 * @param {string} tabId
	 * @return {number|undefined}
	 */
	function getFolderIdByTabId(tabId)
	{
		return FolderComposition.getFolderByTabId(tabId)?.id;
	}

	/**
	 * Props of a service that works in the scope of the folder behind the tab.
	 *
	 * @param {string} tabId
	 * @param {object} [props]
	 * @return {object}
	 */
	function withFolderId(tabId, props = {})
	{
		return {
			...props,
			get folderId()
			{
				return getFolderIdByTabId(tabId);
			},
		};
	}

	/**
	 * Server load entry of a tab whose list is served by the rest of folders. Both fields are
	 * computed and read together when the tab builds its services, so they always describe the same
	 * folder. A tab whose folder does not resolve - a guest, a layout of folders that was never
	 * built - keeps the loader it has today.
	 *
	 * The folder loader is built with the light refresh on: the boundary of the light refresh is the
	 * type of the tab and not its place in the navigation. The switch lives here and not in the
	 * configs of the tabs, because under the layout of folders these props replace theirs, and not
	 * in the fallback: the loaders of the tabs without folders have no short form of their page.
	 *
	 * @param {string} tabId
	 * @param {{ extension: string, props: object }} fallback
	 * @return {{ extension: string, props: object }}
	 */
	function createFolderScopedServerLoad(tabId, fallback)
	{
		return {
			get extension()
			{
				return Type.isNumber(getFolderIdByTabId(tabId)) ? FolderServerLoadExtension : fallback.extension;
			},
			get props()
			{
				const folderId = getFolderIdByTabId(tabId);

				return Type.isNumber(folderId) ? { folderId, lightRefreshEnabled: true } : fallback.props;
			},
		};
	}

	module.exports = { withFolderId, createFolderScopedServerLoad };
});
