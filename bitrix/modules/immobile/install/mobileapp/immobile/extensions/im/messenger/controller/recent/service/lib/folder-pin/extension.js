/**
 * @module im/messenger/controller/recent/service/lib/folder-pin
 */
jn.define('im/messenger/controller/recent/service/lib/folder-pin', (require, exports, module) => {
	const { Type } = require('type');
	const { ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { sortByAggregatedActivityDateWithFolderPin } = require('im/messenger/model/recent');
	const { FolderComposition } = require('im/messenger/controller/recent/service/lib/folder-composition');

	/**
	 * Tells whether a recent row is pinned in the folder a tab shows. The pin set is keyed by chatId
	 * while a row is addressed by dialogId, so the key is resolved through the dialog - the O(1)
	 * direction of the pair. A row with no chat of its own keeps chatId 0 and is no member of a
	 * folder.
	 *
	 * Null means the list has no folder-scoped source of the pin: pins of the portal are not scoped
	 * by folder, or the tab has no folder behind it. Every reader takes the answer from here and
	 * keeps reading the general pin flag while it is null, so the feature is read in a single place
	 * and the readers can not disagree about the source.
	 *
	 * The store is read on every call: the set changes while the list lives, and the options of a
	 * render service are built once.
	 *
	 * @param {number|undefined} folderId
	 * @return {?function(string): boolean}
	 */
	function createFolderPinPredicate(folderId)
	{
		if (!Feature.isFolderScopedPinsAvailable || !Type.isNumber(folderId))
		{
			return null;
		}

		return (dialogId) => {
			const { getters } = serviceLocator.get('core').getStore();
			const chatId = getters['dialoguesModel/getById'](dialogId)?.chatId;

			if (!Type.isNumber(chatId) || chatId === 0)
			{
				return false;
			}

			return getters['folderPinModel/isPinned'](folderId, chatId);
		};
	}

	/**
	 * The folder a list stands in, or undefined when it has none. A nested list is registered under
	 * the tab id of its global namesake - the tasks section of a project under the id of the Tasks
	 * tab - so the folder is read for a root list only: a section of a project has no folder.
	 *
	 * @param {RecentLocator} recentLocator
	 * @return {number|undefined}
	 */
	function resolveFolderId(recentLocator)
	{
		if ((recentLocator.get('parentChatId') ?? ROOT_PARENT_CHAT_ID) !== ROOT_PARENT_CHAT_ID)
		{
			return undefined;
		}

		return FolderComposition.getFolderByTabId(recentLocator.get('id'))?.id;
	}

	/**
	 * The folder a gesture of the list writes the pin into, or null when the list has no
	 * folder-scoped source of the pin. Null is what a writer takes as "pin as today": it moves the
	 * general flag of the row and sends the request without a folder, leaving the scope to the
	 * server. Pins of the portal not scoped by folder land here as well, so a gesture never marks a
	 * set the server did not touch.
	 *
	 * Whether such a source exists is asked of createFolderPinPredicate and of nothing else, so a
	 * gesture can not write to one source while the list is drawn from another.
	 *
	 * @param {RecentLocator} recentLocator
	 * @return {?number}
	 */
	function resolveFolderPinScope(recentLocator)
	{
		const folderId = resolveFolderId(recentLocator);

		return createFolderPinPredicate(folderId) === null ? null : folderId;
	}

	/**
	 * Whether a mutation of the pin set is the one the list is drawn by. Two lists must not answer
	 * it: the one reading the general flag of the row - a set it never reads must not cost it a
	 * rebuild - and the one standing in another folder, because a pin made in one tab would
	 * otherwise rebuild the list of every other. Whether the set is read at all is asked of
	 * createFolderPinPredicate, so a list can not rebuild by a source it does not draw from.
	 *
	 * @param {?number} folderId the folder of the list, null or undefined when it has none
	 * @param {MutationPayload<{folderId: number}>} payload
	 * @return {boolean}
	 */
	function isOwnFolderPinMutation(folderId, payload)
	{
		if (createFolderPinPredicate(folderId) === null)
		{
			return false;
		}

		return payload?.data?.folderId === folderId;
	}

	/**
	 * Sorter of a first page ordered by the pin set of the folder the list stands in, or null when
	 * the list has no folder-scoped source of the pin. Null is what the page queries of the model
	 * take as "order as today": they keep the pinned-first sorter of the general flag.
	 *
	 * The folder is resolved on every call: the layout of folders may arrive after the services of
	 * a tab have been built.
	 *
	 * @param {RecentLocator} recentLocator
	 * @return {?function(MessengerCoreStore['getters']): function(RecentModelState, RecentModelState): number}
	 */
	function createFolderPinSorter(recentLocator)
	{
		const folderId = resolveFolderPinScope(recentLocator);

		return folderId === null ? null : sortByAggregatedActivityDateWithFolderPin(folderId);
	}

	module.exports = {
		createFolderPinPredicate,
		createFolderPinSorter,
		isOwnFolderPinMutation,
		resolveFolderPinScope,
	};
});
