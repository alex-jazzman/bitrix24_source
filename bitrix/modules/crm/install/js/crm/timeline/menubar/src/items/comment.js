import { ajax, Loc, Tag, Text, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Uploader, UploaderEvent } from 'ui.uploader.core';

import { PinChip } from './comment/pin-chip';
import { CommentTextEditorForm } from './comment-text-editor/comment-text-editor-form';
import WithEditor from './witheditor';
import './comment.css';

const MODERN_UPLOADER_EVENTS = [
	UploaderEvent.FILE_ADD_START,
	UploaderEvent.FILE_LOAD_COMPLETE,
	UploaderEvent.FILE_UPLOAD_COMPLETE,
	UploaderEvent.FILE_COMPLETE,
	UploaderEvent.FILE_ERROR,
	UploaderEvent.FILE_REMOVE,
	UploaderEvent.FILE_STATUS_CHANGE,
];

/** @memberof BX.Crm.Timeline.MenuBar */
export default class Comment extends WithEditor
{
	#isTextEditorEnabled: boolean = false;
	#textEditorForm: ?CommentTextEditorForm = null;
	#pinChip: PinChip;
	#modernUploader: Uploader | null = null;
	#legacyUploadEventsTarget: HTMLElement | null = null;
	#isLegacyUploadPending = false;
	#onModernUploaderChange = () => this.#syncUploadState();
	#onLegacyFileIsAppended = () => {
		this.#isLegacyUploadPending = true;
		this.#syncUploadState();
	};

	#onLegacyFileIsAdded = () => {
		this.#isLegacyUploadPending = false;
		this.#syncUploadState();
	};

	initializeSettings(): void
	{
		this.#isTextEditorEnabled = this.getSetting('isTextEditorEnabled', false) === true;
	}

	createLayout(): HTMLElement
	{
		if (this.#isTextEditorEnabled)
		{
			return this.#createTextEditorLayout();
		}

		const limit = this.getSetting('pinnedItemsLimit');
		this.#pinChip = new PinChip({
			ownerTypeId: this.getEntityTypeId(),
			ownerId: this.getEntityId(),
			limit,
			onLimitSwitchOff: () => {
				const message = Loc.getMessage(
					'CRM_TIMELINE_COMMENT_PIN_LIMIT_SWITCHED_OFF',
					{ '#LIMIT#': limit },
				);
				this.showNotify(Text.encode(message));
			},
		});
		const pinChipContainer = Tag.render`
			<div class="crm-timeline-menubar-comment__pin">
				${this.#pinChip.render()}
			</div>
		`;
		this.sendButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_SEND'),
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			onclick: () => this.onSaveButtonClick(),
		});
		this._saveButton = this.sendButton.render();
		this._cancelButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_CANCEL_BTN'),
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			onclick: () => this.onCancelButtonClick(),
		});
		this._input = Tag.render`<textarea  rows="1" class="crm-entity-stream-content-new-comment-textarea" placeholder="${Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER')}"></textarea>`;

		return Tag.render`<div class="crm-entity-stream-content-new-detail --hidden">
					${this._input}
					<div class="crm-entity-stream-content-new-comment-btn-container crm-timeline-menubar-comment__footer">
						${this._saveButton}
						${this._cancelButton.render()}
						${pinChipContainer}
					</div>
				</div>`;
	}

	hasCollapsedState(): Boolean
	{
		return true;
	}

	initializeLayout(): void
	{
		if (this.#isTextEditorEnabled)
		{
			return;
		}

		super.initializeLayout();
	}

	onShow(): void
	{
		if (this.#isTextEditorEnabled)
		{
			void this.#textEditorForm?.prepare();

			return;
		}

		super.onShow();
	}

	#createTextEditorLayout(): HTMLElement
	{
		this.#textEditorForm = new CommentTextEditorForm({
			ownerTypeId: this.getEntityTypeId(),
			ownerId: this.getEntityId(),
			pinnedItemsLimit: this.getSetting('pinnedItemsLimit'),
			callbacks: {
				onFocusChange: (isFocused: boolean) => this.setFocused(isFocused),
				onLockChange: (isLocked: boolean) => this.setLocked(isLocked),
				onLoadFailed: () => this.emitLoadFailedEvent(),
				onFinish: () => this.emitFinishEditEvent(),
				notify: (message: string) => this.showNotify(message),
			},
		});

		return this.#textEditorForm.render();
	}

	doInitialize()
	{
		this.#unbindModernUploader();
		this.#unbindLegacyUploadEvents();
		this._postForm = null;
		this._editor = null;
		this._isRequestRunning = false;
		this._isLocked = false;
		this.#isLegacyUploadPending = false;
		BX.unbind(this._input, "blur", this._blurHandler);
		BX.unbind(this._input, "keyup", this._keyupHandler);
	}

	loadEditor()
	{
		this._editorName = 'CrmTimeLineComment0';

		if (this._postForm)
			return;

		BX.ajax.runAction(
			"crm.api.timeline.loadEditor",
			{ data: { name: this._editorName } }
		).then(this.onLoadEditorSuccess.bind(this));
	}

	onLoadEditorSuccess(result)
	{
		const html = BX.prop.getString(BX.prop.getObject(result, "data", {}), "html", '');
		BX.html(this._editorContainer, html)
			.then(BX.delegate(this.showEditor,this))
			.then(BX.delegate(this.addEvents,this));
	}

	addEvents()
	{
		this.#bindLegacyUploadEvents(this._editorContainer.firstElementChild);
		this.#bindModernUploader();
		this.#syncUploadState();
	}

	#bindLegacyUploadEvents(target: HTMLElement): void
	{
		if (target === this.#legacyUploadEventsTarget)
		{
			return;
		}

		this.#unbindLegacyUploadEvents();
		if (!Type.isDomNode(target))
		{
			return;
		}

		this.#legacyUploadEventsTarget = target;
		BX.addCustomEvent(target, 'onFileIsAppended', this.#onLegacyFileIsAppended);
		BX.addCustomEvent(target, 'onFileIsAdded', this.#onLegacyFileIsAdded);
	}

	#unbindLegacyUploadEvents(): void
	{
		if (!this.#legacyUploadEventsTarget)
		{
			return;
		}

		BX.removeCustomEvent(this.#legacyUploadEventsTarget, 'onFileIsAppended', this.#onLegacyFileIsAppended);
		BX.removeCustomEvent(this.#legacyUploadEventsTarget, 'onFileIsAdded', this.#onLegacyFileIsAdded);
		this.#legacyUploadEventsTarget = null;
	}

	#bindModernUploader(): void
	{
		const editorContainer = this._editorContainer;
		const uploader = Uploader.getInstances().find((candidate) => {
			const fieldName = this.#normalizeUploaderFieldName(candidate.getHiddenFieldName());
			const hiddenFieldsContainer = candidate.getHiddenFieldsContainer();

			return fieldName === 'UF_CRM_COMMENT_FILES'
				&& Type.isDomNode(hiddenFieldsContainer)
				&& editorContainer.contains(hiddenFieldsContainer);
		}) ?? null;

		if (uploader === this.#modernUploader)
		{
			return;
		}

		this.#unbindModernUploader();
		this.#modernUploader = uploader;

		if (this.#modernUploader)
		{
			MODERN_UPLOADER_EVENTS.forEach((eventName) => {
				this.#modernUploader.subscribe(eventName, this.#onModernUploaderChange);
			});
		}
	}

	#unbindModernUploader(): void
	{
		if (!this.#modernUploader)
		{
			return;
		}

		MODERN_UPLOADER_EVENTS.forEach((eventName) => {
			this.#modernUploader.unsubscribe(eventName, this.#onModernUploaderChange);
		});
		this.#modernUploader = null;
	}

	#normalizeUploaderFieldName(fieldName: string): string
	{
		return fieldName.trim().replace(/\[]$/, '');
	}

	#syncUploadState(): void
	{
		const hasModernPendingFiles = this.#modernUploader
			?.getFiles()
			.some((file) => file.isInProgress()) ?? false;
		const isUploading = this.#isLegacyUploadPending || hasModernPendingFiles;

		this.sendButton.setClocking(isUploading);
		this.#pinChip.setUploading(isUploading);
	}

	showEditor()
	{
		if (LHEPostForm)
		{
			window.setTimeout(BX.delegate(function(){
				this._postForm = LHEPostForm.getHandler(this._editorName);
				this._editor = BXHtmlEditor.Get(this._editorName);
				BX.onCustomEvent(this._postForm.eventNode, 'OnShowLHE', [true]);
			} ,this), 100);
		}
	}

	onFocus(e)
	{
		this._input.style.display = 'none';
		if (this._editor && this._postForm)
		{
			this._postForm.eventNode.style.display = 'block';
			this._editor.Focus();
		}
		else
		{
			if (!BX.type.isDomNode(this._editorContainer))
			{
				this._editorContainer = BX.create("div", {attrs: {className: "crm-entity-stream-section-comment-editor"}});
				this._editorContainer.appendChild(
					BX.create("DIV",
						{
							attrs: { className: "crm-timeline-wait" }
						})
				);
				this.getContainer().appendChild(this._editorContainer);
			}

			window.setTimeout(BX.delegate(function(){
				this.loadEditor();
			} ,this), 100);
		}

		this.setFocused(true);
	}

	save()
	{
		if (this.#isTextEditorEnabled)
		{
			return this.#textEditorForm?.submit() ?? Promise.resolve(null);
		}

		let text = '';
		const attachmentList = [];
		const attachmentAllowEditOptions = {};

		if (this._postForm)
		{
			text = this._postForm.oEditor.GetContent();

			this._postForm.eventNode
				.querySelectorAll('input[name="UF_CRM_COMMENT_FILES[]"]')
				.forEach((input) => attachmentList.push(input.value));

			if (Type.isArrayFilled(attachmentList))
			{
				attachmentList.forEach((id: number | string) => {
					const selectorName = `input[name="CRM_TIMELINE_DISK_ATTACHED_OBJECT_ALLOW_EDIT[${id}]"`;
					const selector = this._postForm.eventNode.querySelector(selectorName);
					if (selector)
					{
						attachmentAllowEditOptions[id] = selector.value;
					}
				});
			}
		}
		else
		{
			text = this._input.value;
		}

		if (text === '')
		{
			if (!this.emptyCommentMessage)
			{
				this.emptyCommentMessage = new BX.PopupWindow(
					'timeline_empty_new_comment_' + this.getEntityId(),
					this._saveButton,
					{
						content: BX.message('CRM_TIMELINE_EMPTY_COMMENT_MESSAGE'),
						darkMode: true,
						autoHide: true,
						zIndex: 990,
						angle: {position: 'top', offset: 77},
						closeByEsc: true,
						bindOptions: {
							forceBindPosition: true,
						},
					},
				);
			}

			this.emptyCommentMessage.show();

			return null;
		}

		if (this._isRequestRunning || this._isLocked)
		{
			return null;
		}

		this._isRequestRunning = this._isLocked = true;

		const addedData = {
			fields: {
				ENTITY_ID: this.getEntityId(),
				ENTITY_TYPE_ID: this.getEntityTypeId(),
				COMMENT: text,
				ATTACHMENTS: attachmentList,
			},
		};
		if (this.#pinChip.isActive())
		{
			addedData.pin = 1;
		}

		if (Object.keys(attachmentAllowEditOptions).length > 0)
		{
			addedData.CRM_TIMELINE_DISK_ATTACHED_OBJECT_ALLOW_EDIT = attachmentAllowEditOptions;
		}

		this.#pinChip.setSending(true);

		return ajax.runAction(
			'crm.timeline.comment.add',
			{
				data: addedData,
			},
		).then((result) => {
			this.#pinChip.reset();
			this.#pinChip.setSending(false);
			this.onSaveSuccess();

			return result;
		}).catch((result) => {
			this.showNotify(this.#buildSendErrorContent(result));
			const isPinnedLimitError = Array.isArray(result?.errors)
				&& result.errors.some((error) => error?.code === 'PINNED_LIMIT_EXCEEDED');
			if (isPinnedLimitError)
			{
				this.#pinChip.markLimitReached();
			}
			this.#pinChip.setSending(false);
			this.onSaveFailure();

			return result;
		});
	}

	#buildSendErrorContent(response): string
	{
		const errors = Array.isArray(response?.errors) ? response.errors : [];
		if (errors.some((error) => error?.code === 'NETWORK_ERROR'))
		{
			return Text.encode(Loc.getMessage('CRM_TIMELINE_COMMENT_SEND_ERROR'));
		}

		const messages = errors
			.map((error) => error?.message)
			.filter((message) => Type.isStringFilled(message));

		if (messages.length === 0)
		{
			return Text.encode(Loc.getMessage('CRM_TIMELINE_COMMENT_SEND_ERROR'));
		}

		return messages.map((message) => Text.encode(message)).join('<br>');
	}

	cancel()
	{
		if (this.#isTextEditorEnabled)
		{
			this.#textEditorForm?.cancel();

			return;
		}

		this.#pinChip.reset();
		this._input.value = '';
		this._input.style.minHeight = '';
		if (BX.type.isDomNode(this._editorContainer))
			this._postForm.eventNode.style.display = 'none';

		this._input.style.display = 'block';
		this.setFocused(false);
		this.release();
	}

	onSaveSuccess(data)
	{
		this._isRequestRunning = false;
		this._isLocked = false;
		this.release();

		if (this._postForm)
		{
			this._postForm.reinit('', {});
		}
		this.emitFinishEditEvent();
		this.cancel();
	}

	onSaveFailure()
	{
		this._isRequestRunning = this._isLocked = false;
	}
}
