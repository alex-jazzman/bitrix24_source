import { Type } from 'main.core';
import { getNoteClient } from 'note.client';

// Client of the two backlink actions of DocumentController - one file per domain,
// same shape as history-api.js / favorite-api.js. The server answers a missing document, a forbidden
// one and a switched-off feature identically with 403, so the client has nothing to tell apart here.
const NEUTRAL_COUNT = Object.freeze({ count: 0, isCapped: false });

const ACTION_LIST = 'note.infrastructure.DocumentController.getBacklinks';
const ACTION_COUNT = 'note.infrastructure.DocumentController.getBacklinksCount';
// The public read action. Same parameters and the same shape of the answer, minus the fields a
// visitor has no business seeing: the rows carry no knowledge base of their own (there is one, the
// one behind the link) and the answer stays inside the scope of the link - a source outside it is
// indistinguishable from a source that does not exist.
const PUBLIC_ACTION_LIST = 'note.external.BacklinkController.getBacklinks';
const PUBLIC_ACTION_COUNT = 'note.external.BacklinkController.getBacklinksCount';

export class BacklinksApi
{
	// Keyset page of the documents that link here. `afterCursor` is the `nextCursor` of a
	// previous answer (a raw SOURCE_ID) — an opaque value handed back verbatim, never parsed or built
	// locally. Guard on PRESENCE, not on a filled string: the cursor is a number, so a string check
	// would drop it and refetch the first page forever. Rejects on failure: the list owns its retry.
	static getBacklinks(
		{ documentId, limit = 20, afterCursor = null, isPublicMode = false }: {
			documentId: number,
			limit?: number,
			afterCursor?: mixed,
			isPublicMode?: boolean,
		},
	): Promise<Object>
	{
		const data = {
			documentId: Number(documentId),
			limit: Number(limit),
		};

		if (afterCursor !== null && afterCursor !== undefined)
		{
			data.afterSourceId = afterCursor;
		}

		return getNoteClient().run(isPublicMode === true ? PUBLIC_ACTION_LIST : ACTION_LIST, data);
	}

	// Personal counter of the chip. Never rejects: a refusal means "nothing to show" and
	// has to reach the chip as a zero, not as an error — naming the refusal would leak the very
	// existence of the sources the server just hid.
	static getBacklinksCount(
		{ documentId, isPublicMode = false }: { documentId: number, isPublicMode?: boolean },
	): Promise<{ count: number, isCapped: boolean }>
	{
		return getNoteClient()
			.run(isPublicMode === true ? PUBLIC_ACTION_COUNT : ACTION_COUNT, {
				documentId: Number(documentId),
			})
			.then((payload) => {
				if (!Type.isPlainObject(payload))
				{
					return { ...NEUTRAL_COUNT };
				}

				return {
					count: Number(payload.count) || 0,
					isCapped: payload.isCapped === true,
				};
			})
			.catch(() => ({ ...NEUTRAL_COUNT }));
	}
}
