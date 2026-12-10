/**
 * @module disk/pull/src/list-message
 */
jn.define('disk/pull/src/list-message', (require, exports, module) => {
	/**
	 * Turns the recipients marked by the disk/pull layer into a message for the list engine,
	 * answering both recipients at once in the batch form.
	 *
	 * @param {{
	 *     command?: string,
	 *     objectId?: number,
	 *     actionType?: string,
	 *     addedObjectId?: number,
	 *     parentFolderId?: number,
	 * }} message
	 * @param {{ ADDED: string, UPDATED: string, DELETED: string }} listCommand
	 *     command names of the list engine (StatefulListPull.command)
	 * @return {{
	 *     isBatchMode?: boolean,
	 *     data?: { [command: string]: Array<{ id: number }> },
	 *     params?: { eventName: string, items: Array<{ id: number }> },
	 * }}
	 */
	const buildListMessage = (message, listCommand) => {
		const { objectId, actionType, addedObjectId, parentFolderId } = message;

		if (addedObjectId && parentFolderId)
		{
			return {
				isBatchMode: true,
				data: {
					[listCommand.ADDED]: [{ id: addedObjectId }],
					[listCommand.UPDATED]: [{ id: parentFolderId }],
				},
			};
		}

		if (parentFolderId)
		{
			return {
				params: {
					eventName: listCommand.UPDATED,
					items: [{ id: parentFolderId }],
				},
			};
		}

		return {
			params: {
				eventName: actionType,
				items: [{ id: objectId }],
			},
		};
	};

	module.exports = { buildListMessage };
});
