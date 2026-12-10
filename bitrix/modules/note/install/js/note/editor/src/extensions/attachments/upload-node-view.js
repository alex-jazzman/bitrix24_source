import { Dom, Type } from 'main.core';
import { BitrixVue, markRaw } from 'ui.vue3';
import { NodeSelection } from '@tiptap/pm/state';
import { withInitialFileView } from './file-view-commands';
import { toPositiveInt } from '../../utils/normalize';
import { unmountVueApp } from '../../utils/unmount-vue-app';
import { dispatchAsOwnStep } from '../../utils/dispatch-as-own-step';
import { resolveTargetNodeTypeByPayload } from '../../utils/asset-node-type';
import { ASSET_TYPE_TO_NODE } from './note-asset-parser';
import { getHtmlBlockMaxSize, htmlBlockContent } from '../../services/html-page-routing';
import { takeInsertStep, takePendingWebFile } from '../../services/web-upload-registry';
import { dispatchIntoHistoryStep } from '../../utils/history-step';

export { resolveTargetNodeTypeByPayload };

/**
 * @param {{ documentLess?: boolean }} [options] - `documentLess` for content that belongs to no
 *   document at all: the description of a knowledge base is such content, and refusing its
 *   attachments for the missing id would leave a published description with holes in it. The id is
 *   presentation data here (`data-document-id`), so its absence costs the node nothing.
 */
export function buildAttachmentAttrs(
	payload: Object,
	targetNodeType: string,
	options: { documentLess?: boolean } = {},
): Object | null
{
	const documentId = toPositiveInt(payload.documentId);
	const fileId = toPositiveInt(payload.fileId);
	const showUrl = Type.isStringFilled(payload.showUrl) ? payload.showUrl : '';
	if ((documentId === null && options.documentLess !== true) || fileId === null || showUrl === '')
	{
		return null;
	}

	const downloadUrl = Type.isStringFilled(payload.downloadUrl) ? payload.downloadUrl : showUrl;
	const viewerAttrs = Type.isPlainObject(payload.viewerAttrs) ? payload.viewerAttrs : {};
	const attrs = {
		name: payload.name || '',
		size: Number(payload.size) || 0,
		mimeType: payload.mimeType || '',
		fileId,
		documentId,
		downloadUrl,
		showUrl,
		viewerAttrs,
	};

	if (targetNodeType === 'video')
	{
		const naturalWidth = toPositiveInt(payload.naturalWidth);
		const naturalHeight = toPositiveInt(payload.naturalHeight);

		return {
			...attrs,
			src: showUrl,
			controls: true,
			...(naturalWidth && naturalHeight ? { naturalWidth, naturalHeight } : {}),
		};
	}

	return attrs;
}

function isUploaderInteractiveElement(target: EventTarget | null): boolean
{
	if (!(target instanceof Element))
	{
		return false;
	}

	const interactiveSelectors = [
		'input[type="file"]',
		'button',
		'a',
		'input',
		'[role="button"]',
		// The request field of BitrixGPT in the HTML field: a press on its stroke puts the caret in it.
		'.note-editor-interactive-block-prompt__field',
		'.note-editor-upload-asset-drop',
		'.ui-tile-uploader-selector-link',
		'.ui-tile-uploader-item-menu',
		'.ui-tile-uploader-item-remove',
		'.ui-tile-uploader-item-state-remove',
	];

	return interactiveSelectors.some((selector) => target.closest(selector));
}

// The block itself takes the focus, so that the next Tab goes to its own actions, not to those of the text before it.
function focusBlock(dom: ?Node): void
{
	if (!(dom instanceof HTMLElement))
	{
		return;
	}

	if (!dom.hasAttribute('tabindex'))
	{
		dom.setAttribute('tabindex', '-1');
		dom.addEventListener('blur', () => dom.removeAttribute('tabindex'), { once: true });
	}
	dom.focus({ preventScroll: true });
}

export class VueUploadAssetNodeView
{
	node: Object;
	editor: Object;
	getPos: () => number | undefined;
	extension: Object;
	dataType: string;
	className: string;
	app: Object | null;
	vm: Object | null;
	dom: HTMLElement;

	constructor({ node, editor, getPos, extension, dataType, className }: {
		node: Object,
		editor: Object,
		getPos: () => number | undefined,
		extension: Object,
		dataType: string,
		className: string,
	})
	{
		this.node = node;
		this.editor = editor;
		this.getPos = getPos;
		this.extension = extension;
		this.dataType = dataType;
		this.className = className;
		this.app = null;
		this.vm = null;
		this.lastEditable = Boolean(this.editor?.isEditable);

		this.dom = document.createElement('div');
		this.dom.setAttribute('data-type', dataType);
		this.dom.className = className;
		this.dom.contentEditable = 'false';
		this.applyVisibility(this.lastEditable);

		this.handleEditorUpdate = () => this.syncEditableState();
		this.editor?.on('update', this.handleEditorUpdate);

		this.mountVue();
	}

	applyVisibility(editable: boolean): void
	{
		Dom.style(this.dom, 'display', editable ? '' : 'none');
		this.dom.setAttribute('aria-hidden', editable ? 'false' : 'true');
	}

	syncEditableState(): void
	{
		const editable = Boolean(this.editor?.isEditable);
		if (editable === this.lastEditable)
		{
			return;
		}

		this.lastEditable = editable;
		this.applyVisibility(editable);

		if (!editable)
		{
			this.unmountVue();

			return;
		}

		if (!this.vm)
		{
			this.mountVue();
		}
	}

	unmountVue(): void
	{
		unmountVueApp(this.app, this.dom);
		this.app = null;
		this.vm = null;
		this.dom.innerHTML = '';
	}

	mountVue(): void
	{
		const component = this.extension.options.nodeViewComponent;
		if (!component || !this.editor?.isEditable)
		{
			return;
		}

		const storage = this.editor.storage?.uploadAsset ?? {};
		const host = storage.interactiveBlockHost ?? null;
		this.app = BitrixVue.createApp({
			components: {
				UploadAssetNodeViewComponent: component,
			},
			data: () => ({
				attrs: this.node.attrs,
				interactiveBlock: storage.interactiveBlock ?? null,
				// The chats live outside Vue: their private fields do not survive a reactive proxy.
				host: host ? markRaw(host) : null,
				htmlMaxSize: getHtmlBlockMaxSize(this.editor),
			}),
			computed: {
				canPickFromDisk: () => () => Boolean(this.editor?.storage?.uploadAsset?.canPickFromDisk?.()),
			},
			methods: {
				handleComplete: (payload) => {
					setTimeout(() => {
						this.replaceWithAttachment(payload);
					}, 0);
				},
				handleRemove: () => this.remove(),
				handleDiskPicked: (pickedFiles) => this.replaceWithDiskFiles(pickedFiles),
				// Out of the handler of the uploader that met the page: the field is replaced, its uploader goes.
				handleHtmlPages: (files) => {
					setTimeout(() => this.replaceWithHtmlPages(files), 0);
				},
			},
			// language=Vue
			template: `
				<UploadAssetNodeViewComponent
					:attrs="attrs"
					:on-complete="handleComplete"
					:on-remove="handleRemove"
					:interactive-block="interactiveBlock"
					:host="host"
					:html-max-size="htmlMaxSize"
					:can-pick-from-disk-here="canPickFromDisk"
					:on-disk-picked="handleDiskPicked"
					:on-html-pages="handleHtmlPages"
				/>
			`,
		});
		this.vm = this.app.mount(this.dom);
	}

	update(node: Object): boolean
	{
		// Another tile in the same place (a field given over to the HTML field) is made anew: it takes its own file.
		if (
			node.type !== this.node.type
			|| node.attrs.uploadToken !== this.node.attrs.uploadToken
			|| node.attrs.assetKind !== this.node.attrs.assetKind
		)
		{
			return false;
		}

		this.node = node;
		this.syncEditableState();

		if (this.vm)
		{
			this.vm.attrs = node.attrs;
		}

		return true;
	}

	replaceWithAttachment(payload: Object | null): void
	{
		if (!Type.isPlainObject(payload))
		{
			return;
		}

		const pos = this.resolvePos();
		if (pos === null)
		{
			return;
		}

		const targetNodeType = resolveTargetNodeTypeByPayload(payload);
		const schemaNodeType = this.editor?.state?.schema?.nodes?.[targetNodeType];
		if (!schemaNodeType)
		{
			return;
		}

		const attrs = buildAttachmentAttrs(payload, targetNodeType);
		if (!attrs)
		{
			return;
		}

		const newNode = schemaNodeType.create(withInitialFileView(this.editor, targetNodeType, payload, attrs));
		// uploadAsset is a block node; an inline result (image) must be wrapped in a paragraph
		// so it stays legal at the document root after the replace.
		const paragraphType = this.editor?.state?.schema?.nodes?.paragraph;
		const nodeToInsert = (newNode.isInline && paragraphType)
			? paragraphType.create(null, newNode)
			: newNode;
		const tr = this.editor.state.tr.replaceWith(pos, pos + this.node.nodeSize, nodeToInsert);
		// The block put in the HTML field is undone on its own, as the version BitrixGPT puts there. The focus that was
		// in the field, and is lost with it, goes to the block.
		if (this.node.attrs.assetKind === 'html')
		{
			const active = document.activeElement;
			const hadFocus = !active || active === document.body || this.dom.contains(active);
			if (hadFocus && NodeSelection.isSelectable(nodeToInsert))
			{
				tr.setSelection(NodeSelection.create(tr.doc, pos));
			}
			const insertStep = takeInsertStep(this.node.attrs.uploadToken);
			if (!dispatchIntoHistoryStep(this.editor, tr, insertStep))
			{
				dispatchAsOwnStep(this.editor, tr);
			}
			if (hadFocus)
			{
				this.editor.view.focus();
				focusBlock(this.editor.view.nodeDOM(pos));
			}
		}
		else
		{
			this.editor.view.dispatch(tr);
		}
	}

	// The field gives its place to the files picked on Disk: their blocks get the rest from the batch resolve.
	replaceWithDiskFiles(pickedFiles: Array<{ diskObjectId: number, assetType: string }>): void
	{
		const pos = this.resolvePos();
		if (pos === null || !this.editor?.isEditable)
		{
			return;
		}

		const content = (Array.isArray(pickedFiles) ? pickedFiles : [])
			.map((file) => {
				const nodeType = ASSET_TYPE_TO_NODE[file?.assetType];
				const diskObjectId = toPositiveInt(file?.diskObjectId);

				return (nodeType && diskObjectId !== null) ? { type: nodeType, attrs: { diskObjectId } } : null;
			})
			.filter(Boolean)
		;
		if (content.length > 0)
		{
			this.editor.commands.insertContentAt({ from: pos, to: pos + this.node.nodeSize }, content);
		}
	}

	// The field gives its place to the HTML fields of the pages that came into it (see html-page-routing).
	replaceWithHtmlPages(files: Array<File>): void
	{
		const pos = this.resolvePos();
		const pages = Array.isArray(files) ? files : [];
		if (pos === null || !this.editor?.isEditable || pages.length === 0)
		{
			return;
		}

		const { documentId, collectionId } = this.node.attrs;
		const content = pages.map((file) => htmlBlockContent(file, { documentId, collectionId }));
		this.editor.commands.insertContentAt({ from: pos, to: pos + this.node.nodeSize }, content);
		// A field that did not go in leaves its file behind: it must not stay for the life of the page.
		content.forEach(({ attrs }) => takePendingWebFile(attrs.uploadToken));
	}

	// The failed tile taken out of the text by its own button; the text around it stays as it was.
	remove(): void
	{
		const pos = this.resolvePos();
		if (pos === null || !this.editor?.isEditable)
		{
			return;
		}

		this.editor.view.dispatch(this.editor.state.tr.delete(pos, pos + this.node.nodeSize));
	}

	resolvePos(): number | null
	{
		if (!Type.isFunction(this.getPos))
		{
			return null;
		}

		const pos = this.getPos();

		return Number.isInteger(pos) && pos >= 0 ? pos : null;
	}

	stopEvent(event: Event): boolean
	{
		if (!(event.target instanceof Element) || !this.dom.contains(event.target))
		{
			return false;
		}

		const isInteractive = isUploaderInteractiveElement(event.target);
		switch (event.type)
		{
			case 'mousedown':
			case 'mouseup':
			case 'click':
			case 'touchstart':
			case 'touchend':
			case 'keydown':
			case 'keypress':
			case 'keyup':
				return isInteractive;
			case 'dragenter':
			case 'dragover':
			case 'dragleave':
			case 'drop':
				// Keep uploader drag-and-drop working inside the node.
				return true;
			case 'dragstart':
				// Allow dragging the node itself, but keep controls non-draggable.
				return isInteractive;
			default:
				return isInteractive;
		}
	}

	ignoreMutation(): boolean
	{
		return true;
	}

	destroy(): void
	{
		if (this.handleEditorUpdate)
		{
			this.editor?.off('update', this.handleEditorUpdate);
			this.handleEditorUpdate = null;
		}
		this.forgetInsertStepIfRemoved();
		this.unmountVue();
	}

	// A field removed before its upload ended takes the step of its insert along; one only redrawn keeps it.
	forgetInsertStepIfRemoved(): void
	{
		const token = this.node.attrs.uploadToken;
		const doc = this.editor?.state?.doc;
		if (this.node.attrs.assetKind !== 'html' || !token || !doc)
		{
			return;
		}

		let present = false;
		doc.descendants((node) => {
			present = present || node.attrs?.uploadToken === token;

			return !present;
		});
		if (!present)
		{
			takeInsertStep(token);
		}
	}
}
