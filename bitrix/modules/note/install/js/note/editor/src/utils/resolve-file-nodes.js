import { Type } from 'main.core';
import { getDocumentService } from '../application/document-service';
import { DESCRIPTION_SOURCE, DOCUMENT_SOURCE, isDescriptionSource } from './content-source';
import { resolveTargetNodeTypeByPayload, buildAttachmentAttrs } from '../extensions/attachments/upload-node-view';
import { FileMetaStore } from '../services/file-meta-store';

const FILE_NODE_TYPES = new Set(['imageAttachment', 'fileAttachment', 'video']);

const EMPTY_RESULT = Object.freeze({ resolvedIds: [], failedIds: [], failedById: new Map() });

// The files of a description are asked about by an action that takes the ids alone. The server
// answers about the first 200 of them and drops the tail, so nothing bigger than that is sent - a
// description holding more attachments than that is not a description.
const DESCRIPTION_BATCH_LIMIT = 200;

// The files whose address this reader has already replaced, per editor. The public circuit distrusts
// the addresses the document brought with it (they were written by the workspace and point at the
// combat action), but it distrusts them once: the replacement is a transaction, a transaction is an
// update, an update schedules the next pass, and a pass that asks again replaces again - a request
// every 200 ms for as long as the article stays open. After the first answer the node carries a
// public address like any other, so the ordinary "resolve what has no address" rule applies to it.
const rewrittenByEditor: WeakMap<Object, Set<number>> = new WeakMap();

type ResolveResult = { resolvedIds: number[], failedIds: number[], failedById: Map<number, string> };

// The request asking about each file right now, per editor. Passes come from editor updates, from the
// mount of the document and from genesis, so two of them can start before the first answer arrives.
// A later pass waits for that answer instead of asking again: a second request for a foreign file
// would adopt it twice.
const inFlightByEditor: WeakMap<Object, Map<number, Promise<ResolveResult>>> = new WeakMap();

function getInFlightRequests(editor: Object): Map<number, Promise<ResolveResult>>
{
	const known = inFlightByEditor.get(editor);
	if (known)
	{
		return known;
	}

	const created = new Map();
	inFlightByEditor.set(editor, created);

	return created;
}

function getRewrittenIds(editor: Object): Set<number>
{
	const known = rewrittenByEditor.get(editor);
	if (known)
	{
		return known;
	}

	const created = new Set();
	rewrittenByEditor.set(editor, created);

	return created;
}

// Whether the node already carries exactly what the answer would write into it. A markup that changes
// nothing is still a transaction, and a transaction is what brings the next pass round.
function attrsEqual(left: Object, right: Object): boolean
{
	const keys = new Set([...Object.keys(left), ...Object.keys(right)]);

	for (const key of keys)
	{
		const leftValue = left[key];
		const rightValue = right[key];
		// viewerAttrs is the one nested value here - compared by its serialization, which is also how
		// it is written into the node.
		if (Type.isObject(leftValue) && Type.isObject(rightValue))
		{
			if (JSON.stringify(leftValue) !== JSON.stringify(rightValue))
			{
				return false;
			}
		}
		else if (leftValue !== rightValue)
		{
			return false;
		}
	}

	return true;
}

// Writes what the server answered into the nodes of the document: an address into the ones it
// resolved, the "unavailable" flag into the ones it refused. A node that already carries the answer is
// left alone - see attrsEqual.
function applyResolvedFiles(
	editor: Object,
	urlMap: Map<number, Object>,
	failedById: Map<number, string>,
	documentLess: boolean = false,
): void
{
	if (urlMap.size === 0 && failedById.size === 0)
	{
		return;
	}

	const { tr, doc, schema } = editor.state;
	let changed = false;

	doc.descendants((node, pos) => {
		if (!FILE_NODE_TYPES.has(node.type.name) || isPositiveInteger(node.attrs.diskObjectId))
		{
			return;
		}

		const payload = urlMap.get(node.attrs.fileId);
		if (!payload)
		{
			// Backend-confirmed failure (e.g. reachability-swept file): flag the placeholder
			// fallback. The caller may still delete the node afterwards (see doc comment above).
			if (failedById.has(node.attrs.fileId) && !node.attrs.unavailable)
			{
				tr.setNodeMarkup(pos, undefined, { ...node.attrs, unavailable: true });
				changed = true;
			}

			return;
		}

		// The node type was asserted by the markdown construction ([[image ...]]) and may not
		// match the real file. Re-derive it from the resolved mime/name (same mapping as upload),
		// so e.g. an [[image]] pointing at a PDF becomes a proper file node.
		const desiredType = resolveTargetNodeTypeByPayload(payload);
		const targetType = schema.nodes[desiredType] ? desiredType : node.type.name;
		// The description of a knowledge base names no document, so the payload carries no id of one -
		// and neither does a node the markdown built ([[image fileId=N]] carries documentId: null). For
		// a document the id is taken from the payload or from the node; for a description there is none
		// to take, and the attributes are built without it rather than degrading the node to
		// "unavailable" - which used to hide every file of a published description.
		const attrs = buildAttachmentAttrs(
			{ ...payload, documentId: payload.documentId || node.attrs.documentId },
			targetType,
			{ documentLess },
		);
		if (!attrs)
		{
			if (!node.attrs.unavailable)
			{
				tr.setNodeMarkup(pos, undefined, { ...node.attrs, unavailable: true });
				changed = true;
			}

			return;
		}
		attrs.unavailable = false;
		// Preserve presentation attrs the resolver doesn't carry - otherwise setNodeMarkup
		// (full attr replace) wipes the width/align from a pasted [[image ... width=N align=X]].
		attrs.width = node.attrs.width ?? null;
		attrs.align = node.attrs.align ?? null;
		// [version-diff] Same reason: keep the diff tag so a removed/added image stays painted
		// after it resolves (the resolve is exactly what used to drop the old decoration).
		attrs.diffState = node.attrs.diffState ?? null;
		// The display mode and frame height of a file are the author's choice, not something the server
		// knows - kept the same way, including when the file is adopted under a new id.
		if (targetType === 'fileAttachment')
		{
			attrs.view = node.attrs.view ?? null;
			attrs.height = node.attrs.height ?? null;
		}
		const sameType = targetType === node.type.name;
		if (targetType === 'video')
		{
			attrs.naturalWidth = node.attrs.naturalWidth ?? null;
			attrs.naturalHeight = node.attrs.naturalHeight ?? null;
			// The player controls are a choice of the author, not a property of the file: a video that
			// was a video before the answer keeps them as they were.
			if (sameType)
			{
				attrs.controls = node.attrs.controls ?? true;
			}
		}

		if (sameType && attrsEqual(node.attrs, attrs))
		{
			// Nothing to write: the node already says what the answer says. Writing it anyway would
			// dispatch a transaction, and a transaction brings the next pass - the loop this guards.
			return;
		}

		tr.setNodeMarkup(pos, sameType ? undefined : schema.nodes[targetType], attrs);
		changed = true;
	});

	if (changed)
	{
		// A technical resolve is not an edit: kept out of the history, an undo right after a paste
		// takes back the paste itself instead of the address written into it.
		editor.view.dispatch(tr.setMeta('addToHistory', false));
	}
}

async function requestFiles(source: string, documentId: number, fileIds: number[]): Promise<Object>
{
	if (isDescriptionSource(source))
	{
		return getDocumentService().resolveDescriptionFiles({ fileIds: fileIds.slice(0, DESCRIPTION_BATCH_LIMIT) });
	}

	return getDocumentService().resolveFileUrls({ documentId, fileIds });
}

function isPositiveInteger(value: mixed): boolean
{
	return Number.isInteger(value) && value > 0;
}

function isPlainObject(value: mixed): boolean
{
	return Type.isPlainObject(value);
}

// Whether an own file node still waits for the server: foreign to the document, without an address
// this reader can trust, or without what the viewer needs. Disk nodes are not own files.
function needsResolve(attrs: Object, documentId: number, rewritten: Set<number> | null): boolean
{
	const { fileId, showUrl, viewerAttrs } = attrs;
	const hasShowUrl = Type.isStringFilled(showUrl);
	const belongsToDocument = Number(attrs.documentId) === documentId;
	// `rewritten` is the public circuit: there an address the node came with is worth nothing
	// until this reader has replaced it once. A null is the combat circuit, where a saved
	// address is trusted.
	const hasTrustedAddress = rewritten === null ? hasShowUrl : (hasShowUrl && rewritten.has(fileId));

	return !hasTrustedAddress || !belongsToDocument || !isPlainObject(viewerAttrs);
}

function collectUnresolvedFileIds(
	doc: Object,
	documentId: number,
	skip: Set<number>,
	rewritten: Set<number>,
): number[]
{
	const fileIds: Set<number> = new Set();

	doc.descendants((node) => {
		if (!FILE_NODE_TYPES.has(node.type.name))
		{
			return;
		}

		const { fileId, diskObjectId } = node.attrs;
		if (
			!isPositiveInteger(fileId)
			|| isPositiveInteger(diskObjectId)
			|| skip.has(fileId)
		)
		{
			return;
		}

		if (needsResolve(node.attrs, documentId, rewritten))
		{
			fileIds.add(fileId);
		}
	});

	return [...fileIds];
}

/**
 * The document the files of an editor belong to: 0 for a description, which has no document of its own.
 */
export function getFileOwnerDocumentId(editor: ?Object): number
{
	return editor ? getEditorDocumentId(editor) : 0;
}

function getEditorDocumentId(editor: Object): number
{
	const extension = editor.extensionManager?.extensions?.find((item) => item.name === 'fileAttachment');

	return Number(extension?.options?.getDocumentId?.() ?? 0) || 0;
}

/**
 * Whether an own file node is resolved for this reader: it belongs to the document of the editor,
 * carries an address trusted in the current circuit and is not reported unavailable. The reverse of
 * what the resolve pass collects - a node for which this is false is still waiting for its answer.
 */
export function isFileNodeSettled(editor: Object, attrs: Object): boolean
{
	if (!editor || !attrs)
	{
		return false;
	}

	if (!isPositiveInteger(attrs.fileId) || isPositiveInteger(attrs.diskObjectId) || attrs.unavailable === true)
	{
		return false;
	}

	const rewritten = getDocumentService().isPublicMode() ? (rewrittenByEditor.get(editor) ?? new Set()) : null;

	return !needsResolve(attrs, getEditorDocumentId(editor), rewritten);
}

function buildResolvedFileMap(files: Object[], documentId: number): Map<number, Object>
{
	const result = new Map();
	for (const file of files)
	{
		const resolvedId = Number(file.fileId);
		const originalId = Number(file.originalFileId ?? file.fileId);
		if (resolvedId > 0 && originalId > 0 && file.showUrl)
		{
			result.set(originalId, {
				fileId: resolvedId,
				documentId,
				name: file.name || '',
				size: Number(file.size) || 0,
				mimeType: file.type || '',
				downloadUrl: file.downloadUrl || file.showUrl,
				showUrl: file.showUrl,
				viewerAttrs: file.viewerAttrs || {},
			});
		}
	}

	return result;
}

function buildFailedFileMap(failedFiles: Object[]): Map<number, string>
{
	const result = new Map();
	for (const item of failedFiles)
	{
		const id = Number(item.fileId);
		if (id > 0)
		{
			result.set(id, String(item.message || ''));
		}
	}

	return result;
}

// The files map of the editor answers for the files it knows, so only the rest goes to the server. Its
// addresses are already those of the circuit the editor is in.
function applySeededFiles(
	editor: Object,
	fileIds: number[],
	documentId: number,
	rewritten: Set<number> | null,
	documentLess: boolean,
): Map<number, Object>
{
	const seededMap = buildResolvedFileMap(
		fileIds.map((id) => FileMetaStore.get(editor, id)).filter(Boolean),
		documentId,
	);
	seededMap.forEach((payload, id) => rewritten?.add(id));
	applyResolvedFiles(editor, seededMap, new Map(), documentLess);

	return seededMap;
}

async function requestMissingFiles(
	editor: Object,
	{ source, documentId, fileIds, rewritten, inFlight, documentLess }: {
		source: string,
		documentId: number,
		fileIds: number[],
		rewritten: Set<number> | null,
		inFlight: Map<number, Promise<ResolveResult>>,
		documentLess: boolean,
	},
): Promise<ResolveResult>
{
	if (fileIds.length === 0)
	{
		return EMPTY_RESULT;
	}

	let response = null;
	try
	{
		response = await requestFiles(source, Number(documentId) || 0, fileIds);
	}
	catch
	{
		// Transient failure (network/5xx): report nothing as failed so the caller retries later.
		return EMPTY_RESULT;
	}
	finally
	{
		fileIds.forEach((id) => inFlight.delete(id));
	}

	const files = Array.isArray(response?.files) ? response.files : [];
	const failed = Array.isArray(response?.failed) ? response.failed : [];
	FileMetaStore.seed(editor, files);

	// Key by the node's current id (originalFileId): the backend may adopt a borrowed file,
	// returning a freshly-cloned fileId the node must be remapped to.
	const urlMap = buildResolvedFileMap(files, documentId);
	const failedById = buildFailedFileMap(failed);

	// Every id the server answered about - resolved or refused - has been asked once, which is all the
	// public circuit owes the addresses the document brought with it. An id it said nothing about is
	// left out on purpose: it stays unanswered, and an unanswered file is asked again on the next pass.
	if (rewritten !== null)
	{
		for (const id of [...urlMap.keys(), ...failedById.keys()])
		{
			rewritten.add(id);
		}
	}

	applyResolvedFiles(editor, urlMap, failedById, documentLess);

	return {
		resolvedIds: [...urlMap.keys()],
		failedIds: [...failedById.keys()],
		failedById,
	};
}

/**
 * Resolve missing file URLs by fileId for attachment nodes in the document.
 *
 * Sets showUrl/downloadUrl/name/viewerAttrs (and clears `unavailable`) for every node whose
 * fileId the backend resolved. Nodes the backend reports as failed (e.g. a file the
 * reachability sweep already physically removed) are flagged `unavailable = true` here, which is
 * enough on its own to surface the existing placeholder - this is the fallback
 * for read-only consumers like the version preview, which have no extra caller-side handling.
 * A caller with origin-specific needs (e.g. the live editor's paste-delete flow) may still act on
 * `failedIds`/`failedById` afterwards — marking unavailable first does not preclude removing the
 * node right after.
 *
 * @param {Object} editor — Tiptap editor instance.
 * @param {number} documentId - owning document id (URLs are document-scoped); ignored for the
 *   description source, which belongs to no document.
 * @param {{ skip?: Set<number>, source?: string }} [options] - fileIds to ignore (e.g. already
 *   known-failed) and where to ask: the document (default) or DESCRIPTION_SOURCE.
 * @returns {Promise<{ resolvedIds: number[], failedIds: number[], failedById: Map<number, string> }>}
 */
export async function resolveFileNodes(
	editor: Object,
	documentId: number,
	options: { skip?: Set<number>, source?: string } = {},
): Promise<ResolveResult>
{
	const source = isDescriptionSource(options.source) ? DESCRIPTION_SOURCE : DOCUMENT_SOURCE;
	// A document scopes its files and must name itself; the description has no id to name, so the
	// absent one is not a reason to refuse the pass.
	if (!editor || (!isDescriptionSource(source) && !(Number.isInteger(documentId) && documentId > 0)))
	{
		return EMPTY_RESULT;
	}

	const skip = options.skip instanceof Set ? options.skip : new Set();
	// A saved address is trusted in the combat circuit and worthless in the public one. The resolver
	// writes showUrl/downloadUrl/viewerAttrs into the node itself, a collaborative document carries
	// those attributes inside its Yjs state, and the ones already in there were written by the
	// workspace - they point at the combat file action, which answers a visitor with 401. Nothing on
	// the server can rewrite them (the state is an opaque binary update), so the visitor asks for the
	// addresses of every file anew and overwrites what the document brought with it - once per file,
	// see rewrittenByEditor.
	const isPublicMode = getDocumentService().isPublicMode();
	const rewritten = isPublicMode ? getRewrittenIds(editor) : null;
	const inFlight = getInFlightRequests(editor);
	const unresolvedIds = collectUnresolvedFileIds(editor.state.doc, documentId, skip, rewritten);
	const awaitedIds = new Set(unresolvedIds.filter((id) => inFlight.has(id)));
	const awaited = new Set([...awaitedIds].map((id) => inFlight.get(id)));
	const fileIds = unresolvedIds.filter((id) => !awaitedIds.has(id));
	if (fileIds.length === 0 && awaited.size === 0)
	{
		return EMPTY_RESULT;
	}

	const documentLess = isDescriptionSource(source);
	const seededMap = applySeededFiles(editor, fileIds, documentId, rewritten, documentLess);
	const missingIds = fileIds.filter((id) => !seededMap.has(id));
	const request = requestMissingFiles(editor, {
		source,
		documentId,
		fileIds: missingIds,
		rewritten,
		inFlight,
		documentLess,
	});
	missingIds.forEach((id) => inFlight.set(id, request));

	const answered = await request;
	const others = await Promise.all(awaited);
	const result = {
		resolvedIds: [...seededMap.keys(), ...answered.resolvedIds],
		failedIds: [...answered.failedIds],
		failedById: new Map(answered.failedById),
	};
	for (const other of others)
	{
		result.resolvedIds.push(...other.resolvedIds.filter((id) => awaitedIds.has(id)));
		for (const id of other.failedIds.filter((failedId) => awaitedIds.has(failedId)))
		{
			result.failedIds.push(id);
			result.failedById.set(id, other.failedById.get(id));
		}
	}

	return result;
}
