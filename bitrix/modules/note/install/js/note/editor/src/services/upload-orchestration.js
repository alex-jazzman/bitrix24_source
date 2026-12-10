import { Type } from 'main.core';
import { NodeSelection } from '@tiptap/pm/state';
import { normalizeCollectionId, normalizeDocumentId, toPositiveInt } from '../utils/normalize';
import { ASSET_TYPE_TO_NODE } from '../extensions/attachments/note-asset-parser';
import { buildAttachmentAttrs, resolveTargetNodeTypeByPayload } from '../extensions/attachments/upload-node-view';
import { withInitialFileView } from '../extensions/attachments/file-view-commands';
import {
	createUploadToken,
	stagePendingWebError,
	stagePendingWebFile,
	takePendingWebError,
	takePendingWebFile,
} from './web-upload-registry';
import { routesToHtmlBlock } from './html-page-routing';

const UPLOAD_ASSET_NODE = 'uploadAsset';

// Which block a file of the device becomes is decided by what is inside it, and the page decides it
// on its own: the server is not asked, and it answers nothing about this either way.
const NODE_TYPE_TO_ASSET_KIND = {
	imageAttachment: 'image',
	video: 'video',
	fileAttachment: 'file',
};

export { createUploadToken };

// `select` puts a NodeSelection on the just-inserted (atom) node — used by the attachments hotkey
// so the tile lands focused: click it to browse-and-upload, or move the caret away to keep typing.
// The toolbar `+` buttons pass it falsy and keep the caret after the node, as before.
// `file` is one already chosen: the tile starts uploading it instead of waiting for a choice; an HTML page goes
// to the HTML field whatever field was asked for (see html-page-routing). `position` puts the tile there in
// place of the caret.
export function insertUploadAssetNode(
	editor: Object | null,
	requestedKind: string,
	{ documentId, collectionId, select = false, file = null, error = '', position = null }: {
		documentId?: number | null,
		collectionId?: number | null,
		select?: boolean,
		file?: ?File,
		error?: string,
		position?: ?number,
	} = {},
): ?string
{
	if (!editor)
	{
		return null;
	}

	const assetKind = file && routesToHtmlBlock(editor, file.name) ? 'html' : requestedKind;
	const normalizedDocumentId = normalizeDocumentId(documentId);
	const normalizedCollectionId = normalizeCollectionId(collectionId);
	const from = Number.isInteger(position) ? position : Number(editor.state.selection?.from);
	const to = Number.isInteger(position) ? position : Number(editor.state.selection?.to);
	const hasSelection = Number.isInteger(from) && Number.isInteger(to);
	const range = hasSelection ? { from, to } : editor.state.doc.content.size;
	const insertAnchor = hasSelection ? from : editor.state.doc.content.size;
	const uploadToken = createUploadToken();
	if (file)
	{
		stagePendingWebFile(uploadToken, file);
	}
	else if (error)
	{
		stagePendingWebError(uploadToken, error);
	}

	const chain = editor.chain().focus().insertContentAt(range, {
		type: 'uploadAsset',
		attrs: {
			assetKind,
			documentId: normalizedDocumentId,
			collectionId: normalizedCollectionId,
			status: 'pending',
			errorMessage: '',
			uploadToken,
		},
	});

	if (select)
	{
		// Put a NodeSelection on the tile just inserted (attachments hotkey: click to browse, arrow
		// away to skip). Locate it by its unique uploadToken rather than the pre-insert caret position —
		// insertContentAt splits/maps around the caret, so the node rarely lands exactly at `from`.
		chain.command(({ tr, dispatch }) => {
			if (!dispatch)
			{
				return true;
			}

			const isInsertedTile = (node) => {
				return node.type.name === 'uploadAsset' && node.attrs.uploadToken === uploadToken;
			};

			// Scan around the mapped insertion anchor rather than the whole document: the tile lands next
			// to where the caret was. The token check keeps the scan self-verifying, and a miss (filtered
			// or relocated insert) falls back to the full walk, so correctness never depends on the window.
			let nodePos = null;
			const anchor = tr.mapping.map(insertAnchor, -1);
			tr.doc.nodesBetween(Math.max(0, anchor - 1), Math.min(tr.doc.content.size, anchor + 2), (node, pos) => {
				if (nodePos === null && isInsertedTile(node))
				{
					nodePos = pos;
				}

				return nodePos === null;
			});

			if (nodePos === null)
			{
				tr.doc.descendants((node, pos) => {
					if (nodePos === null && isInsertedTile(node))
					{
						nodePos = pos;
					}

					return nodePos === null;
				});
			}

			if (nodePos !== null)
			{
				try
				{
					tr.setSelection(NodeSelection.create(tr.doc, nodePos));
				}
				catch
				{
					// Node isn't selectable (e.g. filtered on insert) — leave the caret as inserted.
				}
			}

			return true;
		});
	}

	chain.run();

	// The node view of a web tile is made inside the run and takes its file there. A tile that did not
	// go in, or a native one, leaves the file behind: it must not stay for the life of the page.
	if (file)
	{
		takePendingWebFile(uploadToken);
	}
	takePendingWebError(uploadToken);

	return uploadToken;
}

// The pages one after another, each after what went in before it: a block left selected is not replaced by the
// next. `afterSelection` puts the first one after the selection as well, for pages that follow other files.
// A page of Disk that could not be read is a field that says why, in its place among the others.
export function insertHtmlPageBlocks(
	editor: Object | null,
	files: Array<File | { file: ?File, error: string }>,
	{ documentId, collectionId, position = null, afterSelection = false }: {
		documentId?: number | null,
		collectionId?: number | null,
		position?: ?number,
		afterSelection?: boolean,
	} = {},
): Array<string>
{
	return (Array.isArray(files) ? files : []).map((page, index) => {
		const { file, error } = page instanceof File ? { file: page, error: '' } : page;

		return insertUploadAssetNode(editor, 'html', {
			documentId,
			collectionId,
			file,
			error,
			position: index > 0 || afterSelection ? editor?.state?.selection?.to : position,
		});
	}).filter(Boolean);
}

/**
 * Inserts attachment nodes for files picked on Disk, at the caret or over the current selection.
 *
 * Unlike an upload there is no pending tile and no progress: the file already exists, so the final
 * node goes in straight away. Its name, size and links stay empty here and arrive from the batch
 * resolve — the same path that fills them on document open, so a freshly picked file and a reopened
 * one go through identical code.
 */
export function insertDiskAssetNodes(
	editor: Object | null,
	pickedFiles: Array<{ diskObjectId: number, assetType: string }>,
): void
{
	if (!editor || !Array.isArray(pickedFiles) || pickedFiles.length === 0)
	{
		return;
	}

	const content = pickedFiles
		.map((file) => {
			const nodeType = ASSET_TYPE_TO_NODE[file?.assetType];
			const diskObjectId = toPositiveInt(file?.diskObjectId);

			return (nodeType && diskObjectId !== null)
				? { type: nodeType, attrs: { diskObjectId } }
				: null
			;
		})
		.filter(Boolean)
	;

	if (content.length === 0)
	{
		return;
	}

	const from = Number(editor.state.selection?.from);
	const to = Number(editor.state.selection?.to);
	const hasSelection = Number.isInteger(from) && Number.isInteger(to);
	const range = hasSelection ? { from, to } : editor.state.doc.content.size;

	editor.chain().focus().insertContentAt(range, content).run();
}

export function createScopedUploadService(
	uploadAdapter: Object,
	collectionId: mixed,
	documentId: mixed,
): Object
{
	const scopedCollectionId = normalizeCollectionId(collectionId);
	const scopedDocumentId = normalizeDocumentId(documentId);
	if (scopedDocumentId === null)
	{
		return uploadAdapter;
	}

	const addUploadContext = (options = {}) => {
		const merged = {
			...(Type.isPlainObject(options) ? options : {}),
			documentId: scopedDocumentId,
		};
		if (scopedCollectionId !== null)
		{
			merged.collectionId = scopedCollectionId;
		}

		return merged;
	};

	return {
		documentId: scopedDocumentId,
		collectionId: scopedCollectionId,
		pickFile: (...args) => uploadAdapter.pickFile(...args),
		uploadImage: (file = null, options = {}) => uploadAdapter.uploadImage(file, addUploadContext(options)),
		uploadVideo: (file = null, options = {}) => uploadAdapter.uploadVideo(file, addUploadContext(options)),
		uploadVideoWithMeta: (file = null, options = {}) => uploadAdapter.uploadVideoWithMeta(
			file,
			addUploadContext(options),
		),
		uploadFile: (file = null, options = {}) => uploadAdapter.uploadFile(file, addUploadContext(options)),
		uploadFileWithMeta: (file = null, options = {}) => uploadAdapter.uploadFileWithMeta(
			file,
			addUploadContext(options),
		),
		uploadImageByUrl: (url, options = {}) => uploadAdapter.uploadImageByUrl(
			url,
			addUploadContext(options),
		),
	};
}

export function resolveNativeAssetKind(file: Object): string
{
	const nodeType = resolveTargetNodeTypeByPayload({ mimeType: file?.type, name: file?.name });

	return NODE_TYPE_TO_ASSET_KIND[nodeType] ?? 'file';
}

/**
 * A tile of a file of the device: an indicator and not an uploader, which is what `uploadMode` says.
 * It appears the moment the choice is known and fills up as the upload goes.
 *
 * @return {?Object} null when the file carries no label of upload to find the tile by later
 */
export function buildNativeUploadAssetNode(
	file: Object,
	{ documentId, collectionId }: { documentId?: number | null, collectionId?: number | null } = {},
): Object | null
{
	const uploadId = Type.isStringFilled(file?.uploadId) ? file.uploadId : '';
	if (uploadId === '')
	{
		return null;
	}

	return {
		type: UPLOAD_ASSET_NODE,
		attrs: {
			assetKind: resolveNativeAssetKind(file),
			documentId: normalizeDocumentId(documentId),
			collectionId: normalizeCollectionId(collectionId),
			status: 'pending',
			errorMessage: '',
			uploadToken: null,
			uploadMode: 'native',
			uploadId,
			fileName: Type.isStringFilled(file.name) ? file.name : '',
			fileSize: Number(file.size) || 0,
			progress: 0,
		},
	};
}

/**
 * One tile per file of the device, at the caret or over the current selection.
 */
export function insertNativeUploadAssetNodes(
	editor: Object | null,
	files: Array<Object>,
	context: { documentId?: number | null, collectionId?: number | null } = {},
): void
{
	if (!editor || !Array.isArray(files) || files.length === 0)
	{
		return;
	}

	const content = files
		.map((file) => buildNativeUploadAssetNode(file, context))
		.filter(Boolean)
	;

	if (content.length === 0)
	{
		return;
	}

	const from = Number(editor.state.selection?.from);
	const to = Number(editor.state.selection?.to);
	const hasSelection = Number.isInteger(from) && Number.isInteger(to);
	const range = hasSelection ? { from, to } : editor.state.doc.content.size;

	editor.chain().focus().insertContentAt(range, content).run();
}

function findNativeUploadTile(editor: Object | null, uploadId: string): { pos: number, node: Object } | null
{
	if (!editor || !Type.isStringFilled(uploadId))
	{
		return null;
	}

	let found = null;
	editor.state.doc.descendants((node, pos) => {
		if (found === null && node.type.name === UPLOAD_ASSET_NODE && node.attrs.uploadId === uploadId)
		{
			found = { pos, node };
		}

		return found === null;
	});

	return found;
}

/**
 * Moves the tile standing under this label of upload. A label of somebody else's upload finds no
 * tile here and changes nothing.
 *
 * The share of an upload is not an edit of the document: it stays out of the history, or a step back
 * would walk the reader through every percent the file went through.
 */
export function updateNativeUploadTile(editor: Object | null, uploadId: string, attrs: Object): boolean
{
	const tile = findNativeUploadTile(editor, uploadId);
	if (tile === null)
	{
		return false;
	}

	const tr = editor.state.tr.setNodeMarkup(tile.pos, null, { ...tile.node.attrs, ...attrs });
	tr.setMeta('addToHistory', false);
	editor.view.dispatch(tr);

	return true;
}

/**
 * Puts the finished node of the attachment in place of the tile. Which block it is is read out of
 * the fields that came back, by the same rule the web path reads them with.
 */
export function replaceNativeUploadTile(editor: Object | null, uploadId: string, payload: Object): boolean
{
	const tile = findNativeUploadTile(editor, uploadId);
	if (tile === null)
	{
		return false;
	}

	const targetNodeType = resolveTargetNodeTypeByPayload(payload);
	const schemaNodeType = editor.state.schema.nodes?.[targetNodeType];
	const attrs = schemaNodeType ? buildAttachmentAttrs(payload, targetNodeType) : null;
	if (!attrs)
	{
		return false;
	}

	const newNode = schemaNodeType.create(withInitialFileView(editor, targetNodeType, payload, attrs));
	// uploadAsset is a block node; an inline result (image) must be wrapped in a paragraph so it
	// stays legal at the document root after the replace.
	const paragraphType = editor.state.schema.nodes?.paragraph;
	const nodeToInsert = (newNode.isInline && paragraphType)
		? paragraphType.create(null, newNode)
		: newNode
	;

	editor.view.dispatch(
		editor.state.tr.replaceWith(tile.pos, tile.pos + tile.node.nodeSize, nodeToInsert),
	);

	return true;
}

/**
 * Labels of the uploads still going in this document. The reader leaving the editing takes them off
 * one by one: the upload lives in the shell, and a file that arrives after the node is gone would
 * attach itself to the document with nothing in the text to show for it.
 */
export function collectNativeUploadIds(editor: Object | null): Array<string>
{
	if (!editor)
	{
		return [];
	}

	const uploadIds = [];
	editor.state.doc.descendants((node) => {
		if (
			node.type.name === UPLOAD_ASSET_NODE
			&& node.attrs.uploadMode === 'native'
			&& node.attrs.status !== 'error'
			&& Type.isStringFilled(node.attrs.uploadId)
		)
		{
			uploadIds.push(node.attrs.uploadId);
		}

		return true;
	});

	return uploadIds;
}
