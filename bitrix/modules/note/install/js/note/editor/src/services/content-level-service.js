import { ajax, Type } from 'main.core';
import { normalizeLevel } from 'note.ui.document-list';

// The live level of the tree - ordered by POSITION, because in a live tree the order is
// the user's. `collectionId` is optional: inside a node the caller knows only the node, and the
// server reads the base off the parent.
const ACTION_LIVE_LEVEL = 'note.infrastructure.DocumentController.level';
// The level of a node lying in the recycle bin or the archive.
const ACTION_TRASHED_LEVEL = 'note.infrastructure.RecycleBinController.level';
const ACTION_ARCHIVED_LEVEL = 'note.infrastructure.DocumentController.archiveLevel';

const ACTION_BY_STATE = {
	trashed: ACTION_TRASHED_LEVEL,
	archived: ACTION_ARCHIVED_LEVEL,
	live: ACTION_LIVE_LEVEL,
};

const EMPTY_LEVEL = { items: [], nextCursor: null };

/**
 * One level of documents nested in a node, for the block of nested documents in the editor.
 *
 * The state of the opened node decides where the level comes from: a live document reads the live
 * tree, a deleted or archived one reads its own surface - nested documents are shown in the same
 * state as the node they lie in.
 */
export class ContentLevelService
{
	async level(
		{ collectionId = null, parentId = null, state = 'live', cursor = null, limit = 50 }: {
			collectionId?: ?number, parentId?: ?number, state?: string, cursor?: ?Object, limit?: number,
		} = {},
	): Promise<Object>
	{
		const documentId = Number(parentId) || 0;
		if (documentId <= 0)
		{
			return EMPTY_LEVEL;
		}

		const action = ACTION_BY_STATE[state] || ACTION_LIVE_LEVEL;
		const response = await ajax.runAction(action, {
			data: {
				collectionId: Number(collectionId) || null,
				parentId: documentId,
				// The live cursor is a keyset over the manual order, the two state surfaces run one
				// over the date of the operation; the client only carries it back untouched.
				cursor: Type.isPlainObject(cursor) ? cursor : null,
				limit,
			},
		});

		return normalizeLevel(response?.data);
	}
}
