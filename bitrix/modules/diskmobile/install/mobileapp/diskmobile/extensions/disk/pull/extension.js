/**
 * @module disk/pull
 */
jn.define('disk/pull', (require, exports, module) => {
	const { Pull: StatefulListPull } = require('layout/ui/stateful-list/pull');
	const { Command, ObjectType, UnifiedLinkPullStrategy } = require('disk/pull/src/const');
	const {
		createAddedObjectRecipientsMiddleware,
		isParentFolderOnlyRecipient,
	} = require('disk/pull/src/added-object-recipients');
	const { createCommandAllowedMiddleware } = require('disk/pull/src/command-allowed');
	const { buildListMessage } = require('disk/pull/src/list-message');

	const StatefulListActionType = {
		[Command.OBJECT_ADDED]: StatefulListPull.command.ADDED,
		[Command.OBJECT_RENAMED]: StatefulListPull.command.UPDATED,
		[Command.CONTENT_UPDATED]: StatefulListPull.command.UPDATED,
		[Command.OBJECT_MARK_DELETED]: StatefulListPull.command.DELETED,
		[Command.NEW_RECENTS_FILE]: StatefulListPull.command.ADDED,
		[Command.RECENT_FILE_MOVED]: StatefulListPull.command.ADDED,
	};

	const isCommandExists = (command) => Boolean(StatefulListActionType[command]);

	const resolveUnifiedLinkPullStrategy = (command) => {
		if (command === Command.OBJECT_ADDED)
		{
			return UnifiedLinkPullStrategy.RELOAD_LIST;
		}

		if (StatefulListActionType[command] === StatefulListPull.command.UPDATED)
		{
			return UnifiedLinkPullStrategy.UPDATE_ROW;
		}

		return UnifiedLinkPullStrategy.DEFAULT;
	};

	const resolveObjectId = (pullMessage) => {
		if (
			pullMessage.command === Command.NEW_RECENTS_FILE
			|| pullMessage.command === Command.RECENT_FILE_MOVED
		)
		{
			return pullMessage.params?.file?.id;
		}

		if (pullMessage.command === Command.OBJECT_ADDED)
		{
			return pullMessage.params?.addedObject?.id;
		}

		return pullMessage.params?.object?.id;
	};

	/**
	 * Builds the message for the list engine from a message marked by this layer.
	 *
	 * @param {Object} message
	 * @return {Object}
	 */
	const buildPullListMessage = (message) => buildListMessage(message, StatefulListPull.command);

	const createCommandExistsMiddleware = () => (data) => (isCommandExists(data?.command)
		? Promise.resolve(data)
		: Promise.reject(new Error(`Unknown pull command ${data?.command}`)));

	const createResolveObjectIdMiddleware = () => (data) => {
		const objectId = resolveObjectId(data);

		return objectId
			? Promise.resolve({ ...data, objectId })
			: Promise.reject(new Error('Unknown object id'));
	};

	const createResolveActionTypeMiddleware = () => (data) => {
		const actionType = StatefulListActionType[data?.command];

		return actionType
			? Promise.resolve({ ...data, actionType })
			: Promise.reject(new Error('Unknown action type'));
	};

	const createRenameOnlyFilesMiddleware = () => (data) => {
		if (data?.command === Command.OBJECT_RENAMED)
		{
			const type = data?.params?.object?.type;
			if (type === ObjectType.FOLDER)
			{
				return Promise.reject(new Error('Only file renaming allowed'));
			}
		}

		return Promise.resolve(data);
	};

	const createUpdateObjectsOnlyFromCurrentFolderMiddleware = (currentFolderId) => (data) => {
		const actionType = StatefulListActionType[data?.command];

		if (actionType === StatefulListPull.command.UPDATED)
		{
			const receivedFolderId = data?.params?.object?.id;

			return (currentFolderId && receivedFolderId && currentFolderId === receivedFolderId)
				? Promise.resolve(data)
				: Promise.reject(new Error('Updating object from another folder - skip'));
		}

		return Promise.resolve(data);
	};

	const createUpdateObjectsOnlyFromCurrentStatefulListMiddleware = (itemIds) => (data) => {
		const actionType = StatefulListActionType[data?.command];

		if (actionType === StatefulListPull.command.UPDATED && itemIds && Array.isArray(itemIds))
		{
			const objectId = resolveObjectId(data);

			return itemIds.includes(objectId)
				? Promise.resolve(data)
				: Promise.reject(new Error('Updating object not presented in current list - skip'));
		}

		return Promise.resolve(data);
	};

	const createAddRecentFileOnlyFromCurrentStorageMiddleware = (currentStorageId) => (data) => {
		if (
			(data?.command === Command.NEW_RECENTS_FILE || data?.command === Command.RECENT_FILE_MOVED)
			&& currentStorageId
		)
		{
			const receivedStorageId = data?.params?.file?.storageId;

			return (receivedStorageId && receivedStorageId === currentStorageId)
				? Promise.resolve(data)
				: Promise.reject(new Error('Add recent file from another storage - skip'));
		}

		return Promise.resolve(data);
	};

	const DiskPull = {
		Command,
		StatefulListActionType,
		isCommandExists,
		resolveObjectId,
		resolveUnifiedLinkPullStrategy,
	};

	module.exports = {
		DiskPull,
		UnifiedLinkPullStrategy,
		buildPullListMessage,
		createCommandExistsMiddleware,
		createCommandAllowedMiddleware,
		createResolveObjectIdMiddleware,
		createResolveActionTypeMiddleware,
		createRenameOnlyFilesMiddleware,
		createAddedObjectRecipientsMiddleware,
		isParentFolderOnlyRecipient,
		createUpdateObjectsOnlyFromCurrentFolderMiddleware,
		createUpdateObjectsOnlyFromCurrentStatefulListMiddleware,
		createAddRecentFileOnlyFromCurrentStorageMiddleware,
	};
});
