import { Node, mergeAttributes } from '@tiptap/core';
import { VueUploadAssetNodeView } from './upload-node-view';
import { UploadAssetNodeViewComponent } from '../../components/nodes/upload-asset';

// The interactive block when nothing says otherwise: no item, no HTML field, no BitrixGPT part.
export const INTERACTIVE_BLOCK_DEFAULTS = Object.freeze({ enabled: false, aiEnabled: false, presets: [], productName: '' });

export const UploadAsset = Node.create({
	name: 'uploadAsset',
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	addAttributes()
	{
		return {
			assetKind: {
				default: 'file',
			},
			documentId: {
				default: null,
			},
			collectionId: {
				default: null,
			},
			status: {
				default: 'pending',
			},
			errorMessage: {
				default: '',
			},
			uploadToken: {
				default: null,
			},
			// Who uploads: the adapter of the web uploader or the shell. The default keeps the node
			// exactly as it was, so a document saved before this existed reads as it did.
			uploadMode: {
				default: 'web',
			},
			uploadId: {
				default: null,
			},
			fileName: {
				default: '',
			},
			fileSize: {
				default: 0,
			},
			progress: {
				default: 0,
			},
		};
	},
	parseHTML()
	{
		return [{ tag: 'div[data-type="uploadAsset"]' }];
	},
	renderHTML({ HTMLAttributes, node })
	{
		return [
			'div',
			mergeAttributes(HTMLAttributes, {
				'data-type': 'uploadAsset',
				class: 'note-editor-upload-asset',
				contenteditable: 'false',
				'data-asset-kind': node.attrs.assetKind || 'file',
				'data-document-id': node.attrs.documentId || '',
				'data-collection-id': node.attrs.collectionId || '',
				'data-status': node.attrs.status || 'pending',
				'data-upload-mode': node.attrs.uploadMode || 'web',
				'data-upload-id': node.attrs.uploadId || '',
				'data-file-name': node.attrs.fileName || '',
				'data-file-size': node.attrs.fileSize || '',
				'data-progress': node.attrs.progress || 0,
			}),
			node.attrs.errorMessage || '',
		];
	},
	addOptions()
	{
		return {
			nodeViewComponent: UploadAssetNodeViewComponent,
			// Null rather than the defaults: configure() would copy a plain object and lose the reactive one.
			interactiveBlock: null,
		};
	},
	addStorage()
	{
		return {
			interactiveBlock: this.options.interactiveBlock ?? INTERACTIVE_BLOCK_DEFAULTS,
			// The chats of the blocks of this editor, set once the editor is there.
			interactiveBlockHost: null,
			// Whether the upload fields offer the picker of Disk; set by the editor, which knows the window.
			canPickFromDisk: null,
		};
	},
	addNodeView()
	{
		return ({ node, editor, getPos }) => new VueUploadAssetNodeView({
			node,
			editor,
			getPos,
			extension: this,
			dataType: 'uploadAsset',
			className: 'note-editor-upload-asset',
		});
	},
});
