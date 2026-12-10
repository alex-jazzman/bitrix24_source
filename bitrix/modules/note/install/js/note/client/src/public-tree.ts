import { Type } from 'main.core';

import { EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE } from './request-error';

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

// The public read action of the tree. It takes no arguments at all: the link points at exactly one
// knowledge base and the pre-filter of the contour has already checked it.
const PUBLIC_ACTION_TREE = 'note.external.DocumentController.getTree';

let currentRequest: Promise<Object[]> | null = null;

/**
 * The tree of the link, read once for the whole visit.
 *
 * Three parts of the interface walk the same tree - the panel opens branches by it, the list of
 * articles is flattened out of it, the breadcrumb of a document is traced through it - and the
 * answer describes the whole base at once. Each of them used to keep a memory of its own, so one
 * arrival of a visitor asked the server for the same tree three times.
 *
 * The memory therefore lives here, beside the scope of the link and for the same reason: the panel
 * builds a client of its own, the editor takes the one it is given, the list of articles calls
 * `getNoteClient()`. Kept per instance it would be a memory per client, which is what it already
 * was.
 *
 * Staleness is no worse than in the combat circuit: a visitor's channel carries the revoke and
 * nothing else, so no part of the interface learns of a new article until the page is reopened
 * either way. A failed read is not kept - the next opening tries anew.
 */
export function readPublicTree(client: ApiClient): Promise<Object[]>
{
	if (currentRequest === null)
	{
		currentRequest = (async () => {
			try
			{
				const data: mixed = await client.run(PUBLIC_ACTION_TREE, {});

				return Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];
			}
			catch (error)
			{
				// A base too large to answer with a tree is not a failed read: the refusal has already
				// been shown to the visitor by the single point that turns refusals into screens, and
				// everything else about the page - the article, the list of articles, the files - keeps
				// working. It is kept rather than forgotten, so the three parts that walk the tree ask
				// once and not three times.
				const codes: unknown = (error as { codes?: unknown })?.codes;
				if (Array.isArray(codes) && codes.includes(EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE))
				{
					return [];
				}

				forgetPublicTree();

				throw error;
			}
		})();
	}

	return currentRequest;
}

/**
 * Drops what was read. Called with the scope of the link: a tree belongs to the link it was read
 * against, and a tree left behind would be handed to the next mount as if it were its own.
 */
export function forgetPublicTree(): void
{
	currentRequest = null;
}
