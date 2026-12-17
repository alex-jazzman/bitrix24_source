import { ajax, Dom, Event, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Popup } from 'main.popup';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Chip, ChipSize } from 'ui.system.chip';

import { PinChip } from '../comment/pin-chip';
import { createCommentFormApp, type CommentFormRoot } from './form-app';

const NEW_COMMENT_ID = 0;
const ADD_ACTION = 'crm.timeline.comment.add';
const COMMENT_SAVED_EVENT = 'BX.Crm.Timeline.Comment:onSaved';
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
// the field is not mounted yet: the own row stands for the collapsed form, the buttons of the form come with the field
const LOADING_CLASS = '--loading';
// the form is one row of the empty text with its hint and without its footer, as the collapsed form of the todo tab
const COLLAPSED_CLASS = '--collapsed';
// the form goes between the collapsed row and the expanded view by its height, see #resize(); main.css gives the class
// the clip of the content and the appearance of the rows of the expanded view
const RESIZING_CLASS = '--resizing';
// the end of the height transition is waited for by its event; a transition that gives no event (the form is hidden
// in the middle, the page has no frames) is ended by the time of the transition and this reserve, in ms
const RESIZE_END_RESERVE = 100;
// the namespace of crm.timeline.editors.comment-text-editor, shared with crm.timeline.editors.comment-editor
const TEXT_EDITOR_NAMESPACE = 'BX.Crm.Timeline.Editors';

// the exports of crm.timeline.editors.comment-text-editor that the form uses
type TextEditorModule = {
	ALLOW_EDIT_FIELD: string,
	CommentTextArea: Object,
	mapConfigDto(dto: Object): Object,
};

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
	// the config of a new comment that the menu bar gets with the card, as crm.timeline.commenteditor.getConfig answers it
	// for commentId 0; without it the form is not opened
	config?: ?Object,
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
	// the config of a new comment as the card gives it; the field maps it into #config when the form finds the field
	#configDto: ?Object = null;
	#config: ?Object = null;
	#textEditor: ?TextEditorModule = null;
	#app: ?Object = null;
	#root: ?CommentFormRoot = null;
	#editorEvents: Object;
	#isSubmitting: boolean = false;
	#isUploading: boolean = false;
	#isCollapsed: boolean = true;
	#isDestroyed: boolean = false;
	#emptyCommentPopup: ?Popup = null;
	#resizeFrame: ?number = null;
	#resizeTimer: ?number = null;
	#resizeEnd: ?(event: TransitionEvent) => void = null;

	constructor(params: CommentTextEditorFormParams)
	{
		this.#ownerTypeId = params.ownerTypeId;
		this.#ownerId = params.ownerId;
		this.#callbacks = params.callbacks;
		this.#configDto = Type.isPlainObject(params.config) ? params.config : null;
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

		// as the form of the todo tab, the focus expands the form and its loss does not collapse it
		this.#editorEvents = {
			onFocus: (): void => {
				this.#expand();
			},
			onMetaEnter: (): void => {
				void this.submit();
			},
			onChange: (): void => {
				this.#syncSaveButton();
				// a text put in without the focus, e.g. dropped, expands the form as well
				if (!this.#isTextEmpty())
				{
					this.#expand();
				}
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
				${this.#renderRow()}
			</div>
		`;
		this.#saveButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_SEND'),
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			// as in the message form, the button is off until there is a text to send
			disabled: true,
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
				class="crm-entity-stream-content-new-detail crm-entity-stream-content-new-comment-text-editor --hidden ${LOADING_CLASS} ${COLLAPSED_CLASS}"
				data-testid="crm-timeline-comment-text-editor-form"
				onkeydown="${(event: KeyboardEvent) => this.#onKeyDown(event)}"
			>
				${this.#host}
				<div class="crm-entity-stream-content-new-comment-btn-container crm-timeline-menubar-comment__footer">
					${this.#saveButton.render()}
					${this.#cancelButton.render()}
					<div class="crm-timeline-menubar-comment__pin">
						${this.#renderPinChip()}
					</div>
				</div>
			</div>
		`;

		return this.#container;
	}

	/**
	 * The form is shown. The field and the config of a new comment come with the card, see #isLoaded(), so nothing
	 * is loaded: the form is ready at once. A form without the config or without the field on the page tells
	 * the failure after the entry to the tab, so that the menu bar leaves the item it has just selected.
	 * The form stays the own row until a click in it, the field is mounted by the click.
	 */
	prepare(): Promise<boolean>
	{
		if (this.#isLoaded())
		{
			return Promise.resolve(true);
		}

		this.#preparePromise ??= Promise.resolve().then(() => {
			this.#failLoading(Loc.getMessage('CRM_TIMELINE_MENUBAR_COMMENT_EDITOR_LOAD_ERROR'));

			return false;
		});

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
			json[this.#textEditor.ALLOW_EDIT_FIELD] = allowEditOptions;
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
		this.#isDestroyed = true;
		this.#stopResizing();
		this.#app?.unmount();
		this.#app = null;
		this.#root = null;
		this.#emptyCommentPopup?.destroy();
		this.#emptyCommentPopup = null;
		this.#pinChip?.destroy();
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
		this.#isUploading = false;
		this.#pinChip.reset();
		this.#pinChip.setSending(false);
		this.#pinChip.setUploading(false);
		this.#root?.recreate();
		// the new text area is empty, the form is one row again
		this.#setCollapsed(true);
		this.#callbacks.onLockChange(false);
		// the text area is recreated empty on the next tick, the old one still holds the sent text
		this.#applySaveButtonState(true);
		void this.#root?.$nextTick().then(() => this.#syncSaveButton());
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

	/**
	 * The form has the config of a new comment and the field to mount it in. Both come with the card, as the editor
	 * of the message tab: the config with the settings of the item, the field from the server, which puts
	 * crm.timeline.editors.comment-text-editor on the page under the flag only (Item\Comment::loadAssets()).
	 * The form takes the field from the page, see getTextEditorModule(): an import would make it a dependency
	 * of the menu bar (rel), loaded on every card with the flag off as well. The field is looked up at the first need,
	 * when the scripts of the page have run whatever their order, and is kept once found.
	 */
	#isLoaded(): boolean
	{
		if (this.#config !== null)
		{
			return true;
		}

		const textEditor: ?TextEditorModule = this.#configDto === null ? null : getTextEditorModule();
		if (textEditor === null)
		{
			return false;
		}

		this.#textEditor = textEditor;
		this.#config = textEditor.mapConfigDto(this.#configDto);

		return true;
	}

	#failLoading(message: string): void
	{
		// the next entry to the tab tells it again
		this.#preparePromise = null;
		this.#callbacks.notify(message);
		this.#callbacks.onLoadFailed();
	}

	/**
	 * A click or a focus in the own row: the field takes its place expanded, with the caret at the end of the text.
	 * The field and its config are at hand, the field is mounted in the click itself.
	 */
	#open(): void
	{
		if (this.#root || this.#isDestroyed)
		{
			return;
		}

		if (!this.#isLoaded())
		{
			// the menu bar leaves the failed item, the row stays collapsed
			void this.prepare();

			return;
		}

		this.#expand();
		this.#mountFocused();
	}

	// a file dragged over the row goes into the field, as into the collapsed field: the field takes the place of the row
	// collapsed, its drop expands the form
	#onRowDragEnter(event: DragEvent): void
	{
		const types: string[] = [...(event.dataTransfer?.types ?? [])];
		if (!this.#root && this.#isLoaded() && types.includes('Files'))
		{
			this.#mount();
		}
	}

	#mountFocused(): void
	{
		this.#mount();
		this.getTextArea()?.focusEnd();
	}

	#mount(): void
	{
		Dom.clean(this.#host);
		Dom.removeClass(this.#container, LOADING_CLASS);

		const { app, root } = createCommentFormApp(this.#textEditor.CommentTextArea, {
			host: this.#host,
			config: this.#config,
			editorEvents: this.#editorEvents,
			collapsed: this.#isCollapsed,
			onUploadStateChange: (isUploading: boolean) => {
				this.#isUploading = isUploading;
				this.#syncSaveButton();
				this.#pinChip.setUploading(isUploading);
				// a file dropped on the collapsed row expands the form
				if (isUploading)
				{
					this.#expand();
				}
			},
		});

		this.#app = app;
		this.#root = root;
		this.#pinChip.setUploading(false);
		this.#syncSaveButton();
		// a form with a text or attachments is not collapsed
		if (!this.#isEmpty())
		{
			this.#expand();
		}
	}

	/**
	 * The form is expanded by the focus in the editor and by a text or a file put in it, and stays expanded until it is
	 * cancelled or sent. Its focus state is the expanded one, as in the todo tab.
	 */
	#expand(): void
	{
		if (!this.#isCollapsed)
		{
			return;
		}

		this.#setCollapsed(false);
		this.#callbacks.onFocusChange(true);
	}

	#setCollapsed(isCollapsed: boolean): void
	{
		this.#resize(() => {
			this.#isCollapsed = isCollapsed;
			if (isCollapsed)
			{
				Dom.addClass(this.#container, COLLAPSED_CLASS);
			}
			else
			{
				Dom.removeClass(this.#container, COLLAPSED_CLASS);
			}
			this.#root?.setCollapsed(isCollapsed);
		});
	}

	/**
	 * The form goes from its height to the height of the change smoothly, as the form of the todo tab expands.
	 * The form keeps its height while the change is laid out inside it, clipped: the field and the footer
	 * come in their final places. The new height is measured in the next frame, when the field has rendered, and
	 * the transition of main.css takes the form to it; at its end the height is the form's own again. A change in the middle
	 * of a transition starts from the height of the moment. Without the transition (prefers-reduced-motion in main.css),
	 * with the form hidden or out of the page the change is at once.
	 */
	#resize(change: () => void): void
	{
		const container: ?HTMLElement = this.#container;
		const time: number = container ? getHeightTransitionTime(container) : 0;
		if (!container || time === 0 || !container.isConnected || container.getClientRects().length === 0)
		{
			this.#stopResizing();
			change();

			return;
		}

		const startHeight: number = container.getBoundingClientRect().height;
		this.#stopResizing();
		Dom.addClass(container, RESIZING_CLASS);
		Dom.style(container, 'height', `${startHeight}px`);
		change();

		this.#resizeFrame = requestAnimationFrame(() => {
			this.#resizeFrame = null;
			this.#runResize(startHeight, time);
		});
	}

	#runResize(startHeight: number, time: number): void
	{
		const container: HTMLElement = this.#container;
		if (this.#isDestroyed || !container.isConnected || container.getClientRects().length === 0)
		{
			this.#stopResizing();

			return;
		}

		// the own height of the form after the change; auto is not animated, both steps are at once
		Dom.style(container, 'height', null);
		const endHeight: number = container.getBoundingClientRect().height;
		Dom.style(container, 'height', `${startHeight}px`);
		if (Math.abs(endHeight - startHeight) < 0.5)
		{
			this.#stopResizing();

			return;
		}

		// the start height is laid out before the end one, the transition goes between them
		void container.offsetHeight;
		this.#resizeEnd = (event: TransitionEvent): void => {
			if (event.target === container && event.propertyName === 'height')
			{
				this.#stopResizing();
			}
		};
		Event.bind(container, 'transitionend', this.#resizeEnd);
		Event.bind(container, 'transitioncancel', this.#resizeEnd);
		this.#resizeTimer = setTimeout(() => this.#stopResizing(), time + RESIZE_END_RESERVE);
		Dom.style(container, 'height', `${endHeight}px`);
	}

	// the form gets its own height back at once
	#stopResizing(): void
	{
		if (this.#resizeFrame !== null)
		{
			cancelAnimationFrame(this.#resizeFrame);
			this.#resizeFrame = null;
		}

		if (this.#resizeTimer !== null)
		{
			clearTimeout(this.#resizeTimer);
			this.#resizeTimer = null;
		}

		const container: ?HTMLElement = this.#container;
		if (!container)
		{
			return;
		}

		if (this.#resizeEnd !== null)
		{
			Event.unbind(container, 'transitionend', this.#resizeEnd);
			Event.unbind(container, 'transitioncancel', this.#resizeEnd);
			this.#resizeEnd = null;
		}

		Dom.style(container, 'height', null);
		Dom.removeClass(container, RESIZING_CLASS);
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

	// the same rule as in submit(): files without a text are not sent
	#isTextEmpty(): boolean
	{
		const textArea = this.getTextArea();

		return !textArea || textArea.getText().trim() === '';
	}

	#syncSaveButton(): void
	{
		this.#applySaveButtonState(this.#isTextEmpty());
	}

	#applySaveButtonState(isTextEmpty: boolean): void
	{
		const button = this.#saveButton;
		if (!button)
		{
			return;
		}

		if (this.#isUploading)
		{
			if (!button.isClocking())
			{
				button.setClocking(true);
			}

			return;
		}

		if (button.isClocking())
		{
			// setClocking(false) of ui.buttons takes the disabled state off as well, so it is set again right after
			button.setClocking(false);
			button.setDisabled(isTextEmpty);

			return;
		}

		// the editor reports every change, the button is touched only when its state turns
		if (button.isDisabled() !== isTextEmpty)
		{
			button.setDisabled(isTextEmpty);
		}
	}

	// the collapsed form until the field is mounted: the frame of the empty field with its hint, drawn by the form
	// without the field, so that the entry to the tab shows it at once; a click or a focus in it opens the field
	/**
	 * The pin chip of the form has the size and the shape of the chips on the cards of the timeline, as "Annual purchases"
	 * of the repeat sale: the medium chip with the corner radius of the design system instead of the pill. The chip is
	 * shared with the old comment form, which keeps its own size, so the form sets them on its own chip.
	 */
	#renderPinChip(): HTMLElement
	{
		const node = this.#pinChip.render();
		const chip: ?Chip = Chip.getByNode(node);
		chip?.setSize(ChipSize.Md);
		chip?.setRounded(false);

		return node;
	}

	#renderRow(): HTMLElement
	{
		return Tag.render`
			<div
				class="crm-timeline-menubar-comment__row"
				tabindex="-1"
				data-testid="crm-timeline-comment-text-editor-row"
				onclick="${() => this.#open()}"
				onfocus="${() => this.#open()}"
				ondragenter="${(event: DragEvent) => this.#onRowDragEnter(event)}"
			>
				<input
					type="text"
					class="crm-timeline-menubar-comment__row-hint"
					data-testid="crm-timeline-comment-text-editor-proxy"
					aria-label="${Text.encode(Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER') ?? '')}"
					placeholder="${Text.encode(getRowHint())}"
					onfocus="${() => this.#open()}"
				>
			</div>
		`;
	}
}

/**
 * The field that the server has put on the page, null without it. It is read from the namespace of the extension
 * synchronously, so the click in the row mounts the field in the click itself, and without Runtime.loadExtension:
 * the form never asks the server for the field, a page without it gets the failure of the form, as a card without
 * the config. The namespace is shared with crm.timeline.editors.comment-editor, the field is told by its own exports.
 */
function getTextEditorModule(): ?TextEditorModule
{
	const namespace: ?Object = Reflection.getClass(TEXT_EDITOR_NAMESPACE);
	if (
		!namespace
		|| !Type.isFunction(namespace.mapConfigDto)
		|| !Type.isObject(namespace.CommentTextArea)
		|| !Type.isStringFilled(namespace.ALLOW_EDIT_FIELD)
	)
	{
		return null;
	}

	return namespace;
}

// the time of the height transition of the element with its delay in ms, 0 when the height is not animated
function getHeightTransitionTime(element: HTMLElement): number
{
	const style: CSSStyleDeclaration = getComputedStyle(element);
	const properties: string[] = style.transitionProperty.split(',').map((value: string) => value.trim());
	const durations: string[] = style.transitionDuration.split(',');
	const delays: string[] = style.transitionDelay.split(',');
	const index: number = properties.findIndex((property: string) => property === 'height' || property === 'all');
	if (index === -1)
	{
		return 0;
	}

	// the lists of durations and delays repeat when they are shorter than the list of properties
	const toMs = (values: string[]): number => {
		const value: string = values[index % values.length].trim();

		return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000;
	};

	const duration: number = Math.max(0, toMs(durations));

	return duration === 0 ? 0 : duration + Math.max(0, toMs(delays));
}

// the hint of the field of the add form, see getMessageLayoutPlaceholder() of the extension: a portal without
// the translation of the phrase yet keeps the hint of the comment
function getRowHint(): string
{
	const hint: ?string = Loc.getMessage('CRM_TIMELINE_COMMENT_EDITOR_PLACEHOLDER');
	if (Type.isStringFilled(hint))
	{
		return hint;
	}

	return Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER') ?? '';
}
