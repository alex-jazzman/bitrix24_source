import { Type } from 'main.core';
import { getNoteClient } from 'note.client';

// Server rejects restoreVersion with 409 when the patch window is non-empty (SDD P1.T2):
// the client is expected to compact() and retry once — see VersionTimelineComponent.
export const RESTORE_DIRTY_WINDOW_ERROR_CODE = 'NOTE_RESTORE_DIRTY_WINDOW';

export function isRestoreDirtyWindowError(error: mixed): boolean
{
	return (error?.codes ?? []).includes(RESTORE_DIRTY_WINDOW_ERROR_CODE);
}

export class HistoryApi
{
	// Lazy body fetch - only called on click (version-preview), never in a list.
	static async getVersion(
		{ documentId, versionId }: { documentId: number, versionId: number },
	): Promise<Object>
	{
		return getNoteClient().run('note.infrastructure.DocumentController.getVersion', {
			documentId: Number(documentId),
			versionId: Number(versionId),
		});
	}

	// Both snapshots of a comparison in one read. The order asked for is the order returned:
	// `left` is the base of the comparison, `right` its target — the server does not reorder them.
	static async compareVersions(
		{ documentId, leftVersionId, rightVersionId }: {
			documentId: number,
			leftVersionId: number,
			rightVersionId: number,
		},
	): Promise<Object>
	{
		return getNoteClient().run('note.infrastructure.DocumentController.compareVersions', {
			documentId: Number(documentId),
			leftVersionId: Number(leftVersionId),
			rightVersionId: Number(rightVersionId),
		});
	}

	// Requires a prior compact() of the patch window - see the 409 retry flow in
	// VersionTimelineComponent.restoreCurrentVersion().
	//
	// `operationId` is the caller's name for this restore. The server does not store it - it echoes the
	// value in the documentContentOverwritten push, which is how the tab that asked for the restore tells
	// the answer to its own request from a rewrite somebody else made in the meantime. Optional, and a
	// caller that has no use for the distinction sends nothing, exactly as before.
	static async restoreVersion(
		{ documentId, versionId, operationId = null }: {
			documentId: number,
			versionId: number,
			operationId?: string | null,
		},
	): Promise<Object>
	{
		const data: Object = {
			documentId: Number(documentId),
			versionId: Number(versionId),
		};

		if (Type.isStringFilled(operationId))
		{
			data.operationId = operationId;
		}

		return getNoteClient().run('note.infrastructure.DocumentController.restoreVersion', data);
	}

	// Keyset feed page - role visibility is applied server-side before the
	// `types` filter, the filter can only narrow it further (see FeedProvider). An empty
	// `types` list is the server's own "select all"; the caller must NOT send [] when the user
	// deselected everything (that reads as "all") — it short-circuits locally instead.
	// `afterCursor` is an opaque `{ createdAt, id }` handed back from a prior nextCursor — pass
	// it through verbatim, never reconstruct it.
	static async listFeed(
		{ documentId, types = [], limit = 30, afterCursor = null }: {
			documentId: number,
			types?: Array<string>,
			limit?: number,
			afterCursor?: ?Object,
		},
	): Promise<Object>
	{
		const data = {
			documentId: Number(documentId),
			types: Array.isArray(types) ? types : [],
			limit: Number(limit),
		};

		if (Type.isPlainObject(afterCursor))
		{
			data.afterCursor = afterCursor;
		}

		return getNoteClient().run('note.infrastructure.DocumentController.listFeed', data);
	}

	// Server snapshot of "who viewed the document" - the views widget uses
	// this as its base and overlays live awareness join/heartbeat events on top (see
	// views-widget.js). No separate track call exists here on purpose: a view is recorded
	// server-side as a side effect of the awareness `join` message, not by this read.
	static async getViews(
		{ documentId, limit = 50, afterCursor = null }: {
			documentId: number,
			limit?: number,
			afterCursor?: ?{ viewedAt: string, userId: number },
		},
	): Promise<Object>
	{
		const data = {
			documentId: Number(documentId),
			limit: Number(limit),
		};

		if (afterCursor !== null && Type.isPlainObject(afterCursor))
		{
			data.afterCursor = {
				viewedAt: String(afterCursor.viewedAt || ''),
				userId: Number(afterCursor.userId) || 0,
			};
		}

		return getNoteClient().run('note.infrastructure.DocumentController.getViews', data);
	}
}
