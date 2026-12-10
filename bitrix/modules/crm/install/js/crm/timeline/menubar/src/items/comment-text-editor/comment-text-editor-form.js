import { ajax, Dom, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Popup } from 'main.popup';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Line } from 'ui.system.skeleton';

import { PinChip } from '../comment/pin-chip';
import { createCommentFormApp, type CommentFormRoot } from './form-app';

const TEXT_EDITOR_EXTENSION = 'crm.timeline.editors.comment-text-editor';
const NEW_COMMENT_ID = 0;
const ADD_ACTION = 'crm.timeline.comment.add';
const COMMENT_SAVED_EVENT = 'BX.Crm.Timeline.Comment:onSaved';
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const SKELETON_LINE_RADIUS = 8;
// the same delay as WithEditor.onBlur, so that a click on the buttons is not lost
const BLUR_DELAY = 200;

type CommentTextEditorFormCallbacks = {
	onFocusChange(isFocused: boolean): void,
	onLockChange(isLocked: boolean): void,
	onLoadFailed(): void,
	onFinish(): void,
	notify(message: string): void,
};

type CommentTextEditorFormParams = {
	ownerTypeId: number,
	ownerId: number,
	pinnedItemsLimit?: number,
	callbacks: CommentTextEditorFormCallbacks,
};

/** @memberof BX.Crm.Timeline.MenuBar */
export class CommentTextEditorForm
{
	#ownerTypeId: number;
	#ownerId: number;
	#callbacks: CommentTextEditorFormCallbacks;
	#pinChip: PinChip;

	#container: ?HTMLElement = null;
	#host: ?HTMLElement = null;
	#saveButton: ?Button = null;
	#cancelButton: ?Button = null;

	#preparePromise: ?Promise<boolean> = null;
	#config: ?Object = null;
	#allowEditField: ?string = null;
	#app: ?Object = null;
	#root: ?CommentFormRoot = null;
	#editorEvents: Object;
	#isSubmitting: boolean = false;
	#emptyCommentPopup: ?Popup = null;

	constructor(params: CommentTextEditorFormParams)
	{
		this.#ownerTypeId = params.ownerTypeId;
		this.#ownerId = params.ownerId;
		this.#callbacks = params.callbacks;
		this.#pinChip = new PinChip({
			ownerTypeId: this.#ownerTypeId,
			ownerId: this.#ownerId,
			limit: params.pinnedItemsLimit,
			onLimitSwitchOff: () => {
				const message = Loc.getMessage(
					'CRM_TIMELINE_COMMENT_PIN_LIMIT_SWITCHED_OFF',
					{ '#LIMIT#': params.pinnedItemsLimit },
				);
				this.#callbacks.notify(Text.encode(message));
			},
		});
		this.#pinChip.setUploading(true);

		this.#editorEvents = {
			onFocus: (): void => {
				this.#callbacks.onFocusChange(true);
			},
			onBlur: (): void => {
				setTimeout(() => {
					// the balloon of an empty comment points to the send button, the form stays expanded under it
					if (this.#isEmpty() && !this.#emptyCommentPopup?.isShown())
					{
						this.#callbacks.onFocusChange(false);
					}
				}, BLUR_DELAY);
			},
			onMetaEnter: (): void => {
				void this.submit();
			},
		};
	}

	render(): HTMLElement
	{
		if (this.#container)
		{
			return this.#container;
		}

		this.#host = Tag.render`
			<div class="crm-entity-stream-content-new-comment-text-editor-host">
				${this.#renderSkeleton()}
			</div>
		`;
		this.#saveButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_SEND'),
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			props: {
				'data-testid': 'crm-timeline-comment-text-editor-send',
			},
			onclick: () => this.submit(),
		});
		this.#cancelButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_CANCEL_BTN'),
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			props: {
				'data-testid': 'crm-timeline-comment-text-editor-cancel',
			},
			onclick: () => this.cancel(),
		});

		this.#container = Tag.render`
			<div
				class="crm-entity-stream-content-new-detail crm-entity-stream-content-new-comment-text-editor --hidden"
				data-testid="crm-timeline-comment-text-editor-form"
				onkeydown="${(event: KeyboardEvent) => this.#onKeyDown(event)}"
			>
				${this.#host}
				<div class="crm-entity-stream-content-new-comment-btn-container crm-timeline-menubar-comment__footer">
					${this.#saveButton.render()}
					${this.#cancelButton.render()}
					<div class="crm-timeline-menubar-comment__pin">
						${this.#pinChip.render()}
					</div>
				</div>
			</div>
		`;

		return this.#container;
	}

	prepare(): Promise<boolean>
	{
		if (this.#root)
		{
			return Promise.resolve(true);
		}

		this.#preparePromise ??= this.#load();

		return this.#preparePromise;
	}

	getTextArea(): ?Object
	{
		return this.#root?.$refs.textArea ?? null;
	}

	submit(): Promise<?Object>
	{
		const textArea = this.getTextArea();
		if (this.#isSubmitting || !textArea || textArea.isUploading())
		{
			return Promise.resolve(null);
		}

		const text = textArea.getText();
		if (text.trim() === '')
		{
			this.#showEmptyCommentMessage();

			return Promise.resolve(null);
		}

		const attachmentIds = textArea.getAttachmentIds();
		const allowEditOptions = textArea.getAllowEditOptions();
		const json = {
			fields: {
				ENTITY_ID: this.#ownerId,
				ENTITY_TYPE_ID: this.#ownerTypeId,
				COMMENT: text,
				ATTACHMENTS: attachmentIds,
			},
		};
		if (this.#pinChip.isActive())
		{
			json.pin = 1;
		}

		if (Object.keys(allowEditOptions).length > 0)
		{
			json[this.#allowEditField] = allowEditOptions;
		}

		this.#isSubmitting = true;
		this.#pinChip.setSending(true);
		this.#root.setDisabled(true);
		this.#callbacks.onLockChange(true);

		return ajax.runAction(ADD_ACTION, { json }).then(
			(response: Object) => this.#onAddSuccess(response),
			(response: ?Object) => this.#onAddFailure(response),
		);
	}

	cancel(): void
	{
		if (this.#isSubmitting)
		{
			return;
		}

		this.getTextArea()?.discardUploads();
		this.#reset();
		this.#callbacks.onFocusChange(false);
		this.#callbacks.onFinish();
	}

	destroy(): void
	{
		this.#app?.unmount();
		this.#app = null;
		this.#root = null;
		this.#emptyCommentPopup?.destroy();
		this.#emptyCommentPopup = null;
	}

	async #onAddSuccess(response: Object): Promise<Object>
	{
		this.#reset();
		// listeners of the event get the new text area already rendered and enabled
		await this.#root?.$nextTick();

		EventEmitter.emit(COMMENT_SAVED_EVENT, {
			ownerTypeId: this.#ownerTypeId,
			ownerId: this.#ownerId,
			commentId: NEW_COMMENT_ID,
			savedCommentId: Number(response?.data),
		});
		this.#callbacks.onFocusChange(false);
		this.#callbacks.onFinish();

		return response;
	}

	#onAddFailure(response: ?Object): null
	{
		this.#isSubmitting = false;
		this.#root?.setDisabled(false);
		this.#callbacks.onLockChange(false);

		const error = Type.isArrayFilled(response?.errors) ? response.errors[0] : null;
		const message = (Type.isStringFilled(error?.message) && error.code !== NETWORK_ERROR_CODE)
			? Text.encode(error.message)
			: Loc.getMessage('CRM_TIMELINE_COMMENT_SEND_ERROR');
		this.#callbacks.notify(message);
		if (
			Type.isArrayFilled(response?.errors)
			&& response.errors.some((item) => item?.code === 'PINNED_LIMIT_EXCEEDED')
		)
		{
			this.#pinChip.markLimitReached();
		}
		this.#pinChip.setSending(false);

		return null;
	}

	#reset(): void
	{
		this.#isSubmitting = false;
		this.#pinChip.reset();
		this.#pinChip.setSending(false);
		this.#pinChip.setUploading(false);
		this.#root?.recreate();
		this.#callbacks.onLockChange(false);
		this.#setSaveButtonWaiting(false);
	}

	#showEmptyCommentMessage(): void
	{
		this.#emptyCommentPopup ??= new Popup({
			id: `timeline_empty_new_comment_${this.#ownerId}`,
			bindElement: this.#saveButton.render(),
			content: Loc.getMessage('CRM_TIMELINE_EMPTY_COMMENT_MESSAGE'),
			darkMode: true,
			autoHide: true,
			zIndex: 990,
			angle: { position: 'top', offset: 77 },
			closeByEsc: true,
			bindOptions: {
				forceBindPosition: true,
			},
		});

		this.#emptyCommentPopup.show();
		this.getTextArea()?.focusEnd();
	}

	#onKeyDown(event: KeyboardEvent): void
	{
		// Esc does not reset the draft and does not reach the card, which listens to it on document
		if (event.key === 'Escape')
		{
			event.stopPropagation();
		}
	}

	async #load(): Promise<boolean>
	{
		const textEditorModule = await this.#loadTextEditorModule();
		if (!textEditorModule)
		{
			this.#failLoading(Loc.getMessage('CRM_TIMELINE_MENUBAR_COMMENT_EDITOR_LOAD_ERROR'));

			return false;
		}

		try
		{
			this.#config ??= await textEditorModule.fetchCommentEditorConfig({
				ownerTypeId: this.#ownerTypeId,
				ownerId: this.#ownerId,
				commentId: NEW_COMMENT_ID,
			});
		}
		catch (error)
		{
			this.#failLoading(
				Type.isStringFilled(error?.message)
					? Text.encode(error.message)
					: Loc.getMessage('CRM_TIMELINE_MENUBAR_COMMENT_EDITOR_LOAD_ERROR'),
			);

			return false;
		}

		this.#allowEditField = textEditorModule.ALLOW_EDIT_FIELD;
		this.#mount(textEditorModule.CommentTextArea);
		this.#pinChip.setUploading(false);

		return true;
	}

	async #loadTextEditorModule(): Promise<?Object>
	{
		try
		{
			const textEditorModule = await Runtime.loadExtension(TEXT_EDITOR_EXTENSION);

			return Type.isFunction(textEditorModule?.fetchCommentEditorConfig) ? textEditorModule : null;
		}
		catch
		{
			return null;
		}
	}

	#failLoading(message: string): void
	{
		// the next activation loads again
		this.#preparePromise = null;
		this.#callbacks.notify(message);
		this.#callbacks.onLoadFailed();
	}

	#mount(CommentTextArea: Object): void
	{
		Dom.clean(this.#host);

		const { app, root } = createCommentFormApp(CommentTextArea, {
			host: this.#host,
			config: this.#config,
			editorEvents: this.#editorEvents,
			onUploadStateChange: (isUploading: boolean) => {
				this.#setSaveButtonWaiting(isUploading);
				this.#pinChip.setUploading(isUploading);
			},
		});

		this.#app = app;
		this.#root = root;
	}

	#isEmpty(): boolean
	{
		const textArea = this.getTextArea();
		if (!textArea)
		{
			return true;
		}

		return textArea.getText().trim() === '' && textArea.getAttachmentIds().length === 0;
	}

	#setSaveButtonWaiting(isWaiting: boolean): void
	{
		this.#saveButton?.setClocking(isWaiting);
	}

	// the layout of the editor with its toolbar and footer, it stands in the host until the lazy editor is mounted
	#renderSkeleton(): HTMLElement
	{
		return Tag.render`
			<div class="crm-timeline-menubar-comment__skeleton" data-testid="crm-timeline-comment-text-editor-skeleton">
				<div class="crm-timeline-menubar-comment__skeleton-toolbar">
					${Line(126, 16, SKELETON_LINE_RADIUS)}
					${Line(58, 16, SKELETON_LINE_RADIUS)}
					${Line(24, 16, SKELETON_LINE_RADIUS)}
				</div>
				<div class="crm-timeline-menubar-comment__skeleton-body"></div>
				<div class="crm-timeline-menubar-comment__skeleton-footer">
					${Line(56, 10, SKELETON_LINE_RADIUS)}
					${Line(126, 10, SKELETON_LINE_RADIUS)}
					${Line(84, 10, SKELETON_LINE_RADIUS)}
				</div>
			</div>
		`;
	}
}
