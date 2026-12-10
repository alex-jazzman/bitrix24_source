// @flow

export const ASSET_NODE_TYPES: Set<string> = new Set(['imageAttachment', 'fileAttachment', 'video']);

/**
 * @param {Object} editor - Tiptap editor instance.
 * @returns {boolean} true if the document has at least one image/file/video node with a
 * positive integer fileId.
 */
export function hasAttachments(editor: Object): boolean
{
	let found = false;

	editor.state.doc.descendants((node) => {
		if (ASSET_NODE_TYPES.has(node.type.name) && Number.isInteger(node.attrs.fileId) && node.attrs.fileId > 0)
		{
			found = true;
		}
	});

	return found;
}
