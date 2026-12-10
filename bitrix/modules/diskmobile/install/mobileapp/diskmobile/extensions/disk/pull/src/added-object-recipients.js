/**
 * @module disk/pull/src/added-object-recipients
 */
jn.define('disk/pull/src/added-object-recipients', (require, exports, module) => {
	const { Command } = require('disk/pull/src/const');

	/**
	 * Marks the objectAdded event with the views of the current list it is addressed to:
	 * the added object belongs to the opened folder, the parent folder is a row of the current list.
	 * Only ids decide it - params.object.type describes the added object, not the parent folder.
	 *
	 * @param {number} [currentFolderId] id of the folder opened in the list
	 * @param {number[]} [itemIds] ids of the rows the list shows right now
	 * @return {function(
	 *     { command: string, params?: { object?: { id?: number }, addedObject?: { id?: number } } }
	 * ): Promise<{ command: string, addedObjectId?: number, parentFolderId?: number }>}
	 */
	const createAddedObjectRecipientsMiddleware = (currentFolderId, itemIds) => (data) => {
		if (data?.command !== Command.OBJECT_ADDED)
		{
			return Promise.resolve(data);
		}

		const parentFolderId = data?.params?.object?.id;
		const addedObjectId = data?.params?.addedObject?.id;

		const recipients = {};

		if (addedObjectId && parentFolderId && currentFolderId && parentFolderId === currentFolderId)
		{
			recipients.addedObjectId = addedObjectId;
		}

		if (parentFolderId && Array.isArray(itemIds) && itemIds.includes(parentFolderId))
		{
			recipients.parentFolderId = parentFolderId;
		}

		if (!recipients.addedObjectId && !recipients.parentFolderId)
		{
			return Promise.reject(
				new Error('Added object event is not addressed to any view of the current list - skip'),
			);
		}

		// only the ids resolved above may reach the list: same-named fields of the event are dropped
		const payload = { ...data };
		delete payload.addedObjectId;
		delete payload.parentFolderId;

		return Promise.resolve({ ...payload, ...recipients });
	};

	/**
	 * True when the marked message reaches the list only as the row of the parent folder:
	 * nothing was added to the folder opened in the list itself.
	 *
	 * @param {{ addedObjectId?: number, parentFolderId?: number }} [message]
	 * @return {boolean}
	 */
	const isParentFolderOnlyRecipient = (message) => Boolean(message?.parentFolderId) && !message?.addedObjectId;

	module.exports = {
		createAddedObjectRecipientsMiddleware,
		isParentFolderOnlyRecipient,
	};
});
