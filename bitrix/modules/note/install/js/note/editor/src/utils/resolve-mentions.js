import { NoteRequestError } from 'note.client';
import { getDocumentService } from '../application/document-service';
import { isDescriptionSource } from './content-source';

/**
 * Batch-resolve utility for noteMention nodes.
 *
 * Collects mention nodes from the document (deduped by type:id),
 * calls API-01, and returns a Map keyed by "type:id".
 *
 * Unlike file-node resolver, unavailable/inaccessible nodes are NOT removed —
 * they receive unavailable:true as a placeholder (persisted mention remains valid).
 */

const MENTION_NODE_TYPE = 'noteMention';
export const MENTION_BATCH_LIMIT = 200;

export function createMentionSnapshot(mention, fallbackLabel = null)
{
	if (!mention?.available)
	{
		const label = mention?.type === 'document' ? mention.label ?? fallbackLabel : fallbackLabel;

		return Object.freeze({
			label,
			avatar: null,
			url: null,
			available: false,
			isCurrentUser: false,
			unavailable: true,
		});
	}

	return Object.freeze({
		label: mention.label ?? fallbackLabel,
		avatar: mention.avatar ?? null,
		url: mention.url ?? null,
		available: true,
		isCurrentUser: Boolean(mention.isCurrentUser),
		unavailable: false,
	});
}

/**
 * Collects mention nodes from the ProseMirror document.
 * Presentation attributes are deliberately ignored: they can belong to a previous
 * editor session and therefore are not authoritative for the current user.
 * Results are deduped by "type:id" — one entry per unique pair.
 *
 * @param {Object} doc - ProseMirror document.
 * @param {Set<string>} skip - "type:id" keys excluded from this pass.
 * @returns {{ type: string, id: number }[]}
 */
export function collectMentions(doc, skip)
{
	const seen = new Set();
	const items = [];
	const skippedKeys = skip instanceof Set ? skip : new Set();

	doc.descendants((node) => {
		if (node.type.name !== MENTION_NODE_TYPE)
		{
			return;
		}

		const { entityType, entityId } = node.attrs;

		if (!entityType || !(entityId > 0))
		{
			return;
		}

		const key = `${entityType}:${entityId}`;
		if (seen.has(key) || skippedKeys.has(key))
		{
			return;
		}

		seen.add(key);
		items.push({ type: entityType, id: Number(entityId) });
	});

	return items;
}

/**
 * Calls the combat action to resolve a batch of mentions - or, in the public circuit, the public one, which is
 * asked for the document and for this very batch; see DocumentService.resolveMentions. The map is keyed the same
 * way in both cases, so the caller reads one shape. Returns `{ mentions, isCapped }` on success: a Map keyed by
 * "type:id" -> ResolvedMention DTO (a missing key means the backend reported that item as gone/no-access) and the
 * server's own word on whether it cut the answer at its ceiling. Returns null on a transient network/server
 * failure so the caller can distinguish "resolved, item absent" from "request failed" and avoid marking healthy
 * chips as unavailable.
 *
 * `isCapped` is a third state beside those two and the reason it is carried out of here at all: a key missing
 * from a CUT answer was not refused, it was simply not reached, and a caller that reads it as "no access" shows
 * a visitor a lie about a document he may perfectly well open.
 *
 * @param {{ type: string, id: number }[]} items
 * @param {number} documentId - the document the mentions live in. Ignored for the description source,
 *   which belongs to no document.
 * @param {{ source?: string }} [options] - where the mentions live: the document (default) or the
 *   description of a knowledge base (DESCRIPTION_SOURCE).
 * @returns {Promise<{ mentions: Map<string, Object>, isCapped: boolean } | null>}
 */
export async function resolveMentionsBatch(items, documentId = 0, options = {})
{
	if (!items || items.length === 0)
	{
		return { mentions: new Map(), isCapped: false };
	}

	let response = null;
	try
	{
		const service = getDocumentService();
		// The ceiling of the answer is the ceiling of the question: the server resolves at most
		// MENTION_BATCH_LIMIT pairs per request and reports the cut with `isCapped`, so asking about
		// more than that costs the portal the reading of the extra pairs and tells the caller nothing.
		const batch = items.slice(0, MENTION_BATCH_LIMIT);
		response = isDescriptionSource(options.source)
			? await service.resolveDescriptionMentions({ items: batch })
			: await service.resolveMentions({ documentId, items: batch })
		;
	}
	catch (error)
	{
		if (!getDocumentService().isPublicMode())
		{
			// Transient network/server failure - signal the caller to retry, not to give up.
			return null;
		}

		// In the public circuit a refusal is an answer, not a failure: the action refuses a document it
		// will keep refusing (a description carries no id to name at all), and a caller told "try again"
		// asks every few seconds for as long as the page stays open. Only a request that never reached a
		// controller is worth repeating; a refusal comes back as an answer that resolved nothing, so the
		// mentions settle in "unavailable" instead of loading forever.
		return NoteRequestError.fromRejection(error).isRequestFailure
			? null
			: { mentions: new Map(), isCapped: false }
		;
	}

	const mentions = Array.isArray(response?.mentions) ? response.mentions : [];
	const resultMap = new Map();

	for (const mention of mentions)
	{
		if (mention?.type && mention?.id > 0)
		{
			resultMap.set(`${mention.type}:${mention.id}`, mention);
		}
	}

	return { mentions: resultMap, isCapped: response?.isCapped === true };
}
