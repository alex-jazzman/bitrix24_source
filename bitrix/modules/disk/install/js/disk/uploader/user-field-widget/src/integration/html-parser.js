import { Dom, Event, Text, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { UploaderFile } from 'ui.uploader.core';

import type { TileWidgetItem } from 'ui.uploader.tile-widget';
import type MainPostForm from './main-post-form';

export default class HtmlParser
{
	#form: MainPostForm = null;
	#parserId = 'diskfile0';
	#tag: string = '[DISK FILE ID=#id#]';
	#regexp: RegExp = /\[(?:DOCUMENT ID|DISK FILE ID)=(n?[0-9]+)\]/ig;
	#insertions: Array<Object> = [];
	#source: string = '';
	#inserting: boolean = false;
	#setting: boolean = false;
	#pendingEdit: ?Object = null;
	#visualBody: ?HTMLElement = null;
	#visualInputHandler: Function = null;
	syncHighlightsDebounced: Function = null;

	constructor(form: MainPostForm)
	{
		this.#form = form;

		this.syncHighlightsDebounced = Runtime.debounce(this.syncHighlights, 500, this);
		this.#visualInputHandler = this.#handleVisualInput.bind(this);

		// BBCode Parser Registration ([DISK FILE ID=190])
		EventEmitter.emit(this.#form.getEventObject(), 'OnParserRegister', this.getParser());
		this.#bindEditorEvents();
	}

	#bindEditorEvents(): void
	{
		EventEmitter.subscribe(this.getHtmlEditor(), 'OnContentChanged', (event) => {
			if (!this.#inserting)
			{
				this.#syncInsertions(event.getData()[0]);
				this.#insertions.forEach((insertion) => {
					if (!insertion.left && !insertion.right)
					{
						this.#captureDelimiters(insertion);
					}
				});
			}
		});
		const editor = this.getHtmlEditor();
		['OnUndo', 'OnRedo'].forEach((name) => {
			EventEmitter.subscribe(editor, name, () => {
				this.#insertions = [];
				this.#pendingEdit = null;
			});
		});
		EventEmitter.subscribe(editor, 'OnSetViewBefore', () => {
			if (editor.GetViewMode() === 'wysiwyg')
			{
				this.#validateDomDelimiters();
			}
		});
		EventEmitter.subscribe(editor, 'OnSetContentAfter', () => {
			if (!this.#setting && !this.#inserting)
			{
				this.#insertions = [];
				this.#source = '';
				this.#pendingEdit = null;
			}
		});
		this.#bindSourceEvents(editor);
		this.#bindVisualEvents();
		EventEmitter.subscribe(editor, 'OnIframeReInit', () => {
			if (this.#visualBody === editor.GetIframeDoc().body)
			{
				return;
			}
			this.#insertions = [];
			this.#source = '';
			this.#pendingEdit = null;
			this.#bindVisualEvents();
		});
	}

	#bindVisualEvents(): void
	{
		const body = this.getHtmlEditor().GetIframeDoc().body;
		if (this.#visualBody === body)
		{
			return;
		}
		Event.unbind(this.#visualBody, 'beforeinput', this.#visualInputHandler);
		this.#visualBody = body;
		Event.bind(body, 'beforeinput', this.#visualInputHandler);
	}

	#handleVisualInput(event: InputEvent): void
	{
		if (event.inputType.startsWith('history'))
		{
			this.#insertions = [];
		}
		const doc = this.getHtmlEditor().GetIframeDoc();
		const ranges = event.getTargetRanges?.() ?? [];
		this.#insertions = this.#insertions.filter((entry) => {
			return !ranges.some((target) => {
				const range = doc.createRange();
				range.setStart(target.startContainer, target.startOffset);
				range.setEnd(target.endContainer, target.endOffset);

				return [entry.left?.node, entry.right?.node].some((node) => {
					return node && doc.body.contains(node) && range.intersectsNode(node);
				});
			});
		});
	}

	#bindSourceEvents(editor): void
	{
		Event.bind(editor.dom?.textarea, 'beforeinput', (event) => {
			this.#pendingEdit = null;
			this.#syncInsertions(editor.dom.textarea.value);
			if (event.inputType.startsWith('history'))
			{
				this.#insertions = [];

				return;
			}
			let start = editor.dom.textarea.selectionStart;
			let end = editor.dom.textarea.selectionEnd;
			if (start === end && event.inputType === 'deleteContentBackward')
			{
				start--;
			}
			else if (start === end && event.inputType === 'deleteContentForward')
			{
				end++;
			}
			this.#pendingEdit = { start, end, source: this.#source };
			this.#insertions = this.#insertions.filter((entry) => {
				return end <= entry.start || start >= entry.start + entry.text.length;
			});
		});
		Event.bind(editor.dom?.textarea, 'input', () => {
			const content = editor.dom.textarea.value;
			if (!this.#pendingEdit && content === this.#source)
			{
				return;
			}

			if (!this.#applyPendingEdit(content))
			{
				this.#insertions = [];
				this.#source = content;
			}
			this.#pendingEdit = null;
		});
	}

	#applyPendingEdit(content: string): boolean
	{
		const edit = this.#pendingEdit;
		if (edit?.applied === content && this.#source === content)
		{
			return true;
		}

		if (edit && edit.source === this.#source)
		{
			const length = content.length - edit.source.length + edit.end - edit.start;
			const inserted = content.slice(edit.start, edit.start + length);
			if (length >= 0 && edit.source.slice(0, edit.start) + inserted + edit.source.slice(edit.end) === content)
			{
				this.#replaceSource(edit.start, edit.end - edit.start, inserted);
				edit.applied = content;

				return true;
			}
		}

		return false;
	}

	getParser(): Object<string, any>
	{
		return {
			id: this.#parserId,
			init: this.#init.bind(this),
			parse: this.#parse.bind(this),
			unparse: this.#unparse.bind(this),
		};
	}

	/**
	 *
	 * @returns {Window.BXEditor}
	 */
	getHtmlEditor()
	{
		return this.#form.getHtmlEditor();
	}

	insertFile(file: UploaderFile): void
	{
		const editor = this.getHtmlEditor();
		const before = editor.GetContent();
		this.#syncInsertions(before);
		if (editor.GetViewMode() === 'wysiwyg')
		{
			this.#validateDomDelimiters();
		}
		const bbDelimiter: string = file.isImage() ? '\n' : ' ';
		const htmlDelimiter: string = file.isImage() ? '<br>' : '&nbsp;';
		const insertion = {
			text: bbDelimiter + this.createItemBBCode(file) + bbDelimiter,
			start: editor.GetViewMode() === 'code' ? editor.dom?.textarea?.selectionStart : -1,
			tagId: null,
			node: null,
			left: null,
			right: null,
			leftOwned: true,
			rightOwned: true,
		};
		const replacedLength = editor.GetViewMode() === 'code'
			? (editor.dom?.textarea?.selectionEnd ?? 0) - insertion.start
			: 0
		;

		let after = '';
		this.#inserting = true;
		try
		{
			EventEmitter.emit(editor, 'OnInsertContent', [
				insertion.text,
				htmlDelimiter + this.createItemHtml(file, null, insertion) + htmlDelimiter,
			]);
			after = editor.GetContent();
		}
		finally
		{
			this.#inserting = false;
		}
		let removedLength = replacedLength;
		if (editor.GetViewMode() === 'wysiwyg')
		{
			insertion.start = this.#findSourceStart(insertion.tagId, after);
			removedLength = before.length + insertion.text.length - after.length;
			this.#captureDelimiters(insertion);
		}

		const actualText = after.slice(insertion.start, insertion.start + insertion.text.length);
		if (
			insertion.start >= 0
			&& removedLength >= 0
			&& this.#normalizeSpaces(actualText) === insertion.text
			&& this.#normalizeSpaces(before.slice(0, insertion.start) + actualText
				+ before.slice(insertion.start + removedLength)) === this.#normalizeSpaces(after)
		)
		{
			insertion.text = actualText;
			this.#replaceSource(insertion.start, removedLength, actualText);
			this.#syncInsertions(after);
			this.#insertions.push(insertion);
			if (editor.GetViewMode() === 'wysiwyg')
			{
				this.#refreshFromDom(after);
			}
		}
		else
		{
			this.#syncInsertions(after);
		}

		this.syncHighlights();
	}

	removeFile(item: TileWidgetItem): void
	{
		if (this.getHtmlEditor().GetViewMode() === 'wysiwyg')
		{
			const doc = this.getHtmlEditor().GetIframeDoc();
			this.#validateDomDelimiters();
			this.#inserting = true;
			try
			{
				Object.keys(this.getHtmlEditor().bxTags).forEach((tagId: string) => {
					const tag = this.getHtmlEditor().bxTags[tagId];
					if (tag.tag === this.#parserId && tag.serverFileId === item.serverFileId)
					{
						const node = doc.getElementById(tagId);
						if (node)
						{
							const insertion = this.#insertions.find((entry) => entry.tagId === tagId);
							if (insertion)
							{
								this.#removeDelimiter(node.previousSibling, insertion.left, true);
								this.#removeDelimiter(node.nextSibling, insertion.right, false);
							}
							Dom.remove(node);
						}
					}
				});

				this.getHtmlEditor().SaveContent();
				this.#refreshFromDom(this.getHtmlEditor().GetContent());
			}
			finally
			{
				this.#inserting = false;
			}
		}
		else
		{
			// The item has already left the list of the control, so only the tags of the item itself are cut.
			let source = this.getHtmlEditor().GetContent();
			this.#syncInsertions(source);
			const removals = [...source.matchAll(this.#regexp)]
				.filter((match) => this.#isTagOfItem(match[1], item))
				.reverse()
			;
			removals.forEach((match) => {
				const insertion = this.#insertions.find((entry) => entry.start + 1 === match.index);
				const left = insertion?.leftOwned ? 1 : 0;
				const right = insertion?.rightOwned ? 1 : 0;
				const start = match.index - left;
				const length = match[0].length + left + right;
				source = source.slice(0, start) + source.slice(start + length);
				this.#replaceSource(start, length, '');
			});

			this.#setting = true;
			try
			{
				this.getHtmlEditor().SetContent(source);
			}
			finally
			{
				this.#setting = false;
			}
			this.getHtmlEditor().Focus();
		}

		this.syncHighlights();
	}

	#syncInsertions(content: string): void
	{
		if (content === this.#source)
		{
			return;
		}

		if (this.#pendingEdit)
		{
			if (!this.#applyPendingEdit(content))
			{
				this.#insertions = [];
				this.#source = content;
			}

			return;
		}

		if (this.getHtmlEditor().GetViewMode() === 'wysiwyg')
		{
			this.#validateDomDelimiters();
			this.#refreshFromDom(content);

			return;
		}

		const normalized = this.#normalizeSpaces(content);
		const previous = this.#normalizeSpaces(this.#source);
		let start = 0;
		while (start < content.length && start < previous.length && normalized[start] === previous[start])
		{
			start++;
		}
		let end = this.#source.length;
		let newEnd = content.length;
		while (end > start && newEnd > start && previous[end - 1] === normalized[newEnd - 1])
		{
			end--;
			newEnd--;
		}
		this.#replaceSource(start, end - start, content.slice(start, newEnd));
		this.#source = content;
		this.#insertions.forEach((entry) => {
			Object.assign(entry, { text: content.slice(entry.start, entry.start + entry.text.length) });
		});
	}

	#normalizeSpaces(content: string): string
	{
		return content.replaceAll('\u00A0', ' ');
	}

	#replaceSource(start: number, length: number, value: string): void
	{
		this.#insertions = this.#insertions.filter((entry) => {
			if (entry.start >= start + length)
			{
				Object.assign(entry, { start: entry.start + value.length - length });
			}
			else if (entry.start + entry.text.length > start)
			{
				return false;
			}

			return true;
		});
		this.#source = this.#source.slice(0, start) + value + this.#source.slice(start + length);
	}

	#getInsertionNode(insertion: Object): ?Node
	{
		const doc = this.getHtmlEditor().GetIframeDoc();
		if (insertion.node)
		{
			return doc.body.contains(insertion.node) ? insertion.node : null;
		}

		return doc.getElementById(insertion.tagId);
	}

	#captureDelimiters(insertion: Object): void
	{
		const node = this.#getInsertionNode(insertion);
		if (node)
		{
			Object.assign(insertion, {
				tagId: node.id,
				node,
				left: insertion.leftOwned ? { node: node.previousSibling, value: node.previousSibling?.textContent } : null,
				right: insertion.rightOwned ? { node: node.nextSibling, value: node.nextSibling?.textContent } : null,
			});
		}
	}

	#findSourceStart(tagId: string, content: string, node: ?Node = null): number
	{
		const editor = this.getHtmlEditor();
		const tag = editor.bxTags[node?.id ?? tagId];
		if (!tag)
		{
			return -1;
		}
		const nodes = [...editor.GetIframeDoc().querySelectorAll('[id]')].filter((element) => {
			const candidate = editor.bxTags[element.id];

			return candidate?.tag === this.#parserId && candidate.serverFileId === tag.serverFileId;
		});
		const matches = [...content.matchAll(this.#regexp)]
			.filter((match) => match[1] === String(tag.serverFileId))
		;
		if (
			nodes.length !== matches.length
			|| (!node && nodes.filter((candidate) => candidate.id === tagId).length !== 1)
		)
		{
			return -1;
		}
		const index = node ? nodes.indexOf(node) : nodes.findIndex((candidate) => candidate.id === tagId);

		return index >= 0 ? matches[index].index - 1 : -1;
	}

	#validateDomDelimiters(): void
	{
		this.#insertions = this.#insertions.filter((entry) => {
			const node = this.#getInsertionNode(entry);
			if (!node)
			{
				return false;
			}
			Object.assign(entry, {
				leftOwned: entry.leftOwned && this.#matchesDelimiter(node.previousSibling, entry.left),
				rightOwned: entry.rightOwned && this.#matchesDelimiter(node.nextSibling, entry.right),
			});

			return true;
		});
	}

	#refreshFromDom(content: string): void
	{
		this.#source = content;
		this.#insertions = this.#insertions.filter((entry) => {
			const start = this.#findSourceStart(entry.tagId, content, this.#getInsertionNode(entry));
			const text = content.slice(start, start + entry.text.length);
			if (start < 0 || this.#normalizeSpaces(text) !== this.#normalizeSpaces(entry.text))
			{
				return false;
			}
			Object.assign(entry, { start, text });
			this.#captureDelimiters(entry);

			return true;
		});
	}

	#matchesDelimiter(node: Node, owned: ?Object): boolean
	{
		return Boolean(node && node === owned?.node && node.textContent === owned.value);
	}

	#removeDelimiter(node: Node, owned: ?Object, left: boolean): void
	{
		if (!this.#matchesDelimiter(node, owned))
		{
			return;
		}

		if (node.nodeName === 'BR')
		{
			Dom.remove(node);
		}
		else if (node.nodeType === Node.TEXT_NODE)
		{
			const offset = left ? node.textContent.length - 1 : 0;
			if (node.textContent[offset] === '\u00A0' || node.textContent[offset] === ' ')
			{
				node.deleteData(offset, 1);
			}
		}
	}

	selectItem(file: UploaderFile): void
	{
		file.setCustomData('tileSelected', true);
	}

	deselectItem(file: UploaderFile): void
	{
		file.setCustomData('tileSelected', false);
	}

	syncHighlights(): void
	{
		const doc = this.getHtmlEditor().GetIframeDoc();
		const inserted: Set<number | string> = new Set();
		Object.keys(this.getHtmlEditor().bxTags).forEach((tagId: string): void => {
			const tag = this.getHtmlEditor().bxTags[tagId];
			if (tag.tag === this.#parserId && doc.getElementById(tagId))
			{
				inserted.add(tag.serverFileId);
			}
		});

		let hasInsertedItems = false;

		const files: UploaderFile[] = this.#form.getUserFieldControl().getFiles();
		files.forEach((file: UploaderFile): void => {
			if (inserted.has(file.getServerFileId()))
			{
				hasInsertedItems = true;
				this.selectItem(file);
			}
			else
			{
				this.deselectItem(file);
			}
		});

		if (this.#form.getUserFieldControl().getPhotoTemplateMode() === 'auto')
		{
			this.#form.getUserFieldControl().setPhotoTemplate(hasInsertedItems ? 'gallery' : 'grid');
		}
	}

	createItemHtml(file: UploaderFile, id: string, insertion: ?Object = null): string
	{
		const tagId = this.getHtmlEditor().SetBxTag(false, {
			tag: this.#parserId,
			serverFileId: file.getServerFileId(),
			hideContextMenu: true,
			fileId: file.getServerFileId(),
		});
		if (insertion)
		{
			Object.assign(insertion, { tagId, node: null, left: null, right: null });
		}

		if (file.isImage())
		{
			const imageSrc = this.getHtmlEditor().bbCode ? file.getPreviewUrl() : file.getServerPreviewUrl();
			const previewWidth = this.getHtmlEditor().bbCode ? file.getPreviewWidth() : file.getServerPreviewWidth();
			const previewHeight = this.getHtmlEditor().bbCode ? file.getPreviewHeight() : file.getServerPreviewHeight();

			const renderWidth = 600; // half size of imagePreviewWidth
			const renderHeight = 600; // half size of imagePreviewHeight
			const ratioWidth: number = renderWidth / previewWidth;
			const ratioHeight: number = renderHeight / previewHeight;
			const ratio: number = Math.min(ratioWidth, ratioHeight);

			const useOriginalSize = ratio > 1; // image is too small
			const width = useOriginalSize ? previewWidth : previewWidth * ratio;
			const height = useOriginalSize ? previewHeight : previewHeight * ratio;

			return `<img style="max-width: 90%;" width="${width}" height="${height}" data-bx-file-id="${Text.encode(file.getServerFileId())}" id="${tagId}" src="${imageSrc}" title="${Text.encode(file.getName())}" data-bx-paste-check="Y" />`;
		}

		if (file.getCustomData('fileType') === 'player')
		{
			return `<img contenteditable="false" class="bxhtmled-player-surrogate" data-bx-file-id="${Text.encode(file.getServerFileId())}" id="${tagId}" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-bx-paste-check="Y" />`;
		}

		return `<span contenteditable="false" data-bx-file-id="${Text.encode(file.getServerFileId())}" id="${tagId}" style="color: #2067B0; border-bottom: 1px dashed #2067B0; margin:0 2px;">${Text.encode(file.getName())}</span>`;
	}

	createItemBBCode(file: UploaderFile): string
	{
		return this.#tag.replace('#id#', file.getServerFileId());
	}

	#init(htmlEditor): void
	{
		// stub
	}

	#parse(content): string
	{
		const source = this.#setting ? this.#source : (this.getHtmlEditor().dom?.textarea?.value ?? content);
		this.#syncInsertions(source);
		const parsedMatches = [...content.matchAll(this.#regexp)];
		if (parsedMatches.length === 0)
		{
			return content;
		}

		this.syncHighlightsDebounced();
		const sourceMatches = [...source.matchAll(this.#regexp)];
		const occurrences = new Map();

		return content.replace(
			this.#regexp,
			(str, id): string => {
				const index = occurrences.get(id) ?? 0;
				occurrences.set(id, index + 1);
				const { objectId, attachedId } = this.#getIds(id);

				const files: UploaderFile[] = this.#form.getUserFieldControl().getFiles();
				const insertedFile: UploaderFile = files.find((file: UploaderFile) => {
					return file.getServerFileId() === attachedId || file.getCustomData('objectId') === objectId;
				});

				if (insertedFile)
				{
					this.selectItem(insertedFile);

					const sourceGroup = sourceMatches.filter((match) => match[1] === id);
					const parsedGroup = parsedMatches.filter((match) => match[1] === id);
					const match = sourceGroup.length === parsedGroup.length ? sourceGroup[index] : null;
					const insertion = match
						? this.#insertions.find((entry) => entry.start + 1 === match.index)
						: null
					;

					return this.createItemHtml(insertedFile, id, insertion);
				}

				return str;
			},
		);
	}

	#unparse(bxTag): string
	{
		const { serverFileId } = bxTag;

		const files: UploaderFile[] = this.#form.getUserFieldControl().getFiles();
		const uploaderFile: UploaderFile = files.find((file: UploaderFile): boolean => {
			return file.getServerFileId() === serverFileId;
		});

		if (uploaderFile)
		{
			return this.createItemBBCode(uploaderFile);
		}

		return '';
	}

	#isTagOfItem(id: string, item: TileWidgetItem): boolean
	{
		if (id === String(item.serverFileId))
		{
			return true;
		}

		const { objectId, attachedId } = this.#getIds(id);

		return (
			(attachedId !== null && attachedId === item.serverFileId)
			|| (objectId !== null && objectId === item.customData?.objectId)
		);
	}

	#getIds(id: string): { objectId: ?number, attachedId: ?number}
	{
		let objectId: ?number = null;
		let attachedId: ?number = null;
		if (id[0] === 'n')
		{
			objectId = Text.toInteger(id.replace('n', ''));
		}
		else
		{
			attachedId = Text.toInteger(id);
		}

		return { objectId, attachedId };
	}
}
