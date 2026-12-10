import { getEditorSchema } from '../../utils/build-schema';
import { VIDEO_EMBED_FORM_NODE } from '../../extensions/attachments/video-embed-form.ts';

// The content of a copy is the JSON of the article cleaned of everything that belongs to this session
// or to the original: the server neither parses nor stores JSON, so these rules exist here and nowhere
// else. The copy is resolved by its own readers once it opens - addresses, the document id and the
// viewer data come back from the resolver (see resolve-file-nodes.js).

const FILE_NODE_TYPES = new Set(['imageAttachment', 'fileAttachment', 'video']);
const DROPPED_NODE_TYPES = new Set(['uploadAsset', VIDEO_EMBED_FORM_NODE]);
const TRANSIENT_ATTRS = new Set(['documentId', 'showUrl', 'downloadUrl', 'viewerAttrs', 'unavailable', 'diffState']);

type ProseMirrorJson = { type: string, attrs?: Object, content?: ProseMirrorJson[], marks?: Object[], text?: string };

function isPositiveInteger(value: mixed): boolean
{
	return Number.isInteger(value) && value > 0;
}

function getDefaultAttributeValue(nodeType: Object | null, attributeName: string): mixed
{
	return nodeType?.spec?.attrs?.[attributeName]?.default ?? null;
}

function isTransientAttribute(attributeName: string): boolean
{
	return TRANSIENT_ATTRS.has(attributeName) || attributeName.startsWith('upload');
}

function cleanFileAttrs(node: ProseMirrorJson, nodeType: Object | null): Object
{
	const attrs = { ...node.attrs };
	const hasFileId = isPositiveInteger(attrs.fileId);
	const hasDiskObjectId = isPositiveInteger(attrs.diskObjectId);
	if (hasFileId && hasDiskObjectId)
	{
		throw new Error('duplicate:invalid-attachment');
	}

	const attributeNames = new Set([...Object.keys(nodeType?.spec?.attrs ?? {}), ...Object.keys(attrs)]);
	for (const attributeName of attributeNames)
	{
		if (isTransientAttribute(attributeName))
		{
			attrs[attributeName] = getDefaultAttributeValue(nodeType, attributeName);
		}
	}

	// The address of a file of the original is not an address of the copy. A standalone video has no
	// file behind it at all: its address is the content.
	if (node.type === 'video' && (hasFileId || hasDiskObjectId))
	{
		attrs.src = getDefaultAttributeValue(nodeType, 'src');
	}

	return attrs;
}

function cleanContent(node: ProseMirrorJson, schema: Object, cleanNode: Function): ProseMirrorJson
{
	if (!Array.isArray(node.content))
	{
		return { ...node };
	}

	const content = node.content.map((child) => cleanNode(child)).filter((child) => child !== null);
	if (content.length === 0 && node.content.length > 0)
	{
		// The container held nothing but what was dropped. An empty one is not a valid node, so it gets
		// what its schema fills it with - an empty paragraph for a cell or a list item.
		const filled = schema.nodes[node.type]?.createAndFill(node.attrs ?? null);

		return { ...node, content: filled?.toJSON().content ?? [] };
	}

	return { ...node, content };
}

/**
 * The JSON of the article as the copy is going to carry it. The input is not changed.
 * Throws Error('duplicate:invalid-attachment') for a file node naming both a file and a Disk object.
 */
export function cleanDuplicateJson(json: ProseMirrorJson, schema: Object = getEditorSchema()): ProseMirrorJson
{
	const cleanNode = (node: ProseMirrorJson): ProseMirrorJson | null => {
		if (DROPPED_NODE_TYPES.has(node.type))
		{
			return null;
		}

		const cleaned = cleanContent(node, schema, cleanNode);
		if (FILE_NODE_TYPES.has(node.type))
		{
			cleaned.attrs = cleanFileAttrs(node, schema.nodes[node.type] ?? null);
		}

		return cleaned;
	};

	return cleanNode(json);
}

/**
 * The attachments the copy refers to: what the duplicate request names and the server checks against
 * the tokens of the markdown.
 */
export function collectDuplicateAssets(json: ProseMirrorJson): { fileIds: number[], diskObjectIds: number[] }
{
	const fileIds = new Set();
	const diskObjectIds = new Set();

	const visit = (node: ProseMirrorJson) => {
		if (FILE_NODE_TYPES.has(node.type))
		{
			if (isPositiveInteger(node.attrs?.fileId))
			{
				fileIds.add(node.attrs.fileId);
			}

			if (isPositiveInteger(node.attrs?.diskObjectId))
			{
				diskObjectIds.add(node.attrs.diskObjectId);
			}
		}

		(node.content ?? []).forEach((child) => visit(child));
	};
	visit(json);

	return { fileIds: [...fileIds], diskObjectIds: [...diskObjectIds] };
}

/**
 * Points the file nodes at the files the server copied for the copy. A file it could not copy stays as
 * the placeholder of an unavailable file - silently, the copy is made anyway. The input is not changed.
 */
export function rewriteDuplicateJson(
	json: ProseMirrorJson,
	files: Array<{ originalFileId: number, fileId: number }>,
	skipped: number[],
): ProseMirrorJson
{
	const fileMap = new Map(files.map(({ originalFileId, fileId }) => [Number(originalFileId), Number(fileId)]));
	const skippedIds = new Set(skipped.map(Number));

	const rewriteNode = (node: ProseMirrorJson): ProseMirrorJson => {
		const rewritten = Array.isArray(node.content)
			? { ...node, content: node.content.map((child) => rewriteNode(child)) }
			: { ...node }
		;
		const fileId = node.attrs?.fileId;
		if (!FILE_NODE_TYPES.has(node.type) || !isPositiveInteger(fileId))
		{
			return rewritten;
		}

		if (fileMap.has(fileId))
		{
			rewritten.attrs = { ...node.attrs, fileId: fileMap.get(fileId) };
		}
		else if (skippedIds.has(fileId))
		{
			rewritten.attrs = { ...node.attrs, fileId: null, unavailable: true };
		}

		return rewritten;
	};

	return rewriteNode(json);
}
