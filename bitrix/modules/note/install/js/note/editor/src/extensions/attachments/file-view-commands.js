import { NodeSelection } from '@tiptap/pm/state';
import { Type } from 'main.core';

const FILE_NODE = 'fileAttachment';
const HTML_FILE_NAME = /\.html?$/i;

export type FileView = 'full' | null;

// Marks a step in which the author switched the view of a file himself.
export const FILE_VIEW_SWITCH_META = 'noteFileViewSwitch';

// The phrase a screen reader hears once the view is switched: the block is drawn anew, the change is said aloud.
export function fileViewAnnouncement(view: FileView): string
{
	return view === 'full' ? 'NOTE_EDITOR_FILE_VIEW_FULL_DONE' : 'NOTE_EDITOR_FILE_VIEW_COMPACT_DONE';
}

/**
 * The largest HTML file the Disk viewer shows in this editor; 0 - no viewer, every file stays a plaque.
 */
export function getHtmlViewerMaxSize(editor: ?Object): number
{
	const extension = editor?.extensionManager?.extensions?.find((item) => item.name === FILE_NODE);
	const limit = Number(extension?.options?.htmlViewerMaxSize);

	return Number.isFinite(limit) && limit > 0 ? limit : 0;
}

export function isHtmlFileName(name: mixed): boolean
{
	return Type.isString(name) && HTML_FILE_NAME.test(name);
}

/**
 * An HTML page of this document the viewer takes can be shown either way; a file of Disk, another type or a
 * page over the limit stays a plaque.
 */
export function canSwitchFileView(attrs: ?Object, limit: number): boolean
{
	const fileId = Number(attrs?.fileId);
	const size = Number(attrs?.size);

	return limit > 0
		&& isHtmlFileName(attrs?.name)
		&& Number.isInteger(fileId) && fileId > 0
		&& !(Number(attrs?.diskObjectId) > 0)
		&& !(size > limit)
	;
}

/**
 * How a file just uploaded in the editor is shown: an HTML page the viewer takes opens as a frame, anything
 * else - and any page while there is no viewer - is a plaque.
 */
export function initialFileView(payload: ?{ name?: string, size?: number }, limit: number): FileView
{
	const size = Number(payload?.size);

	return limit > 0 && isHtmlFileName(payload?.name) && Number.isFinite(size) && size >= 0 && size <= limit
		? 'full'
		: null
	;
}

/**
 * The attributes of a node that finished uploading in this editor, with the view a new file opens in. Only a
 * new upload gets it: a file met by the resolve pass keeps the view its document has.
 */
export function withInitialFileView(editor: ?Object, targetNodeType: string, payload: Object, attrs: Object): Object
{
	if (targetNodeType !== FILE_NODE)
	{
		return attrs;
	}

	return { ...attrs, view: initialFileView(payload, getHtmlViewerMaxSize(editor)) };
}

/**
 * `setFileView(view)` - shows the selected file block as a frame ('full') or as a plaque (null). One step
 * of history; the size of the frame stays on the node, so the block opens again as it was left.
 */
export function createFileViewCommands(): Object
{
	return {
		setFileView: (view: FileView) => ({ state, tr, dispatch }) => {
			const { selection } = state;
			if (!(selection instanceof NodeSelection) || selection.node.type.name !== FILE_NODE)
			{
				return false;
			}

			const next = view === 'full' ? 'full' : null;
			if ((selection.node.attrs.view ?? null) === next)
			{
				return false;
			}

			if (dispatch)
			{
				const pos = selection.from;
				tr.setNodeMarkup(pos, undefined, { ...selection.node.attrs, view: next });
				tr.setSelection(NodeSelection.create(tr.doc, pos));
				tr.setMeta(FILE_VIEW_SWITCH_META, true);
			}

			return true;
		},
	};
}
