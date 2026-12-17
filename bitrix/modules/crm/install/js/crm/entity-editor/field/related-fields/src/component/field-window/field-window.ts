import { Dom, Event, Loc, Runtime, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Popup, type PositionEvent } from 'main.popup';
import { AirButtonStyle, Button, ButtonSize, type ButtonOptions } from 'ui.buttons';
import { DialogBackground } from 'ui.system.dialog';
import { Line } from 'ui.system.skeleton';
import { Headline } from 'ui.system.typography';
import 'ui.icon-set.outline';

import {
	type FieldDescriptor,
	type MultifieldValue,
	type RelatedEntity,
	type RelatedFieldsDataSource,
} from '../../model/related-entity/types';
import { createControl, type FieldControl } from '../field-controls/field-controls';
import { FieldsView } from '../fields-view/fields-view';

import './field-window.css';

// the width of the reference window: a stretched control (a line of text, a list, a selector) takes it, a control that
// needs more widens the window
const REFERENCE_WIDTH = 360;
// the window keeps this far from the edges of the visible area and is not wider than the visible area less it on each
// side
const VIEWPORT_MARGIN = 16;
// a narrow control (a date, a date with the time) does not fill the reference window: the window stands at its lower
// bound - the short title and "Save" / "Cancel" in one line - and the control takes its whole working width
const NARROW_CONTROL_CLASS = 'crm-related-fields-fill-date';
const NARROW_WINDOW_CLASS = '--narrow-control';
// the bar of the placeholder: the full width of the field (the kit line takes 100% without a width), the height
// and the radius of the kit field --m
const LOADER_BAR_WIDTH = 0;
const LOADER_BAR_HEIGHT = 34;
const LOADER_BAR_RADIUS = 8;
// Enter saves from these fields of a single-line control; a button keeps its own action
const SINGLE_LINE_FIELDS: ReadonlySet<string> = new Set(['INPUT', 'SELECT']);
const FOCUSABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([type="hidden"])',
	'select',
	'textarea',
	'[tabindex]:not([tabindex="-1"])',
].join(', ');

export type FieldWindowOptions = {
	dataSource: RelatedFieldsDataSource,
	entityKey: string,
	fieldName: string,
	// the name of the field: the title of the window before the descriptor comes
	title: string,
	// the multifield value to change; without it a new value is added
	valueId?: number,
	// the node that opened the window: the window is bound to it and gives the focus back to it
	returnFocusTo: HTMLElement,
};

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

// The messages of a refusal of the source through a space; '' when it carries none
function refusalText(reason: unknown): string
{
	const errors: unknown = Type.isPlainObject(reason) ? (reason as Record<string, unknown>).errors : null;
	if (!Type.isArray(errors))
	{
		return '';
	}

	return errors
		.map((error: unknown) => (Type.isPlainObject(error) ? (error as Record<string, unknown>).message : ''))
		.filter((message: unknown) => Type.isStringFilled(message))
		.join(' ');
}

// The types of ui.buttons ask for collapsedIcon, a button without an icon does not need it
function buttonOptionsOf(options: Omit<ButtonOptions, 'collapsedIcon'>): ButtonOptions
{
	return options as ButtonOptions;
}

function isInDocument(node: HTMLElement | null | undefined): node is HTMLElement
{
	return Type.isElementNode(node) && document.body.contains(node);
}

// The node itself or the first node in it that takes the focus
function focusNode(node: HTMLElement | null | undefined): boolean
{
	if (!isInDocument(node))
	{
		return false;
	}

	const target = node.matches(FOCUSABLE) ? node : node.querySelector<HTMLElement>(FOCUSABLE);
	target?.focus();

	return target !== null && document.activeElement === target;
}

/**
 * The window of one field: the AIR dialog with the control of the field by its descriptor. "Save" writes the
 * field with saveField of the source and redraws the live view of the entity; "Cancel", the cross and Esc write
 * nothing. One window on the page: while it is open, another open gives the focus back to it; a click outside
 * does not close it. The width of the window follows its control. The window stays in the visible area: a high or a
 * wide control scrolls in its body.
 */
export class FieldWindow
{
	static #current: FieldWindow | null = null;

	#options: FieldWindowOptions;
	#popupId: string;
	#descriptor: FieldDescriptor | null = null;
	#control: FieldControl | null = null;
	#popup: Popup | null = null;
	// the node the popup is placed by
	#boundTo: HTMLElement | null = null;
	// the column of the header, the body and the footer: its height is bound by the visible area
	#contentNode: HTMLElement | null = null;
	#bodyNode: HTMLElement | null = null;
	// a growing body (the detailed form of an address) moves the window back into the visible area
	#bodyObserver: ResizeObserver | null = null;
	#loaderNode: HTMLElement | null = null;
	#errorNode: HTMLElement | null = null;
	#closeButton: HTMLElement | null = null;
	#saveButton: Button | null = null;
	#isSaving: boolean = false;
	#isSaved: boolean = false;
	// an address is being found: "Save" waits, the old one would be sent
	#isSaveLocked: boolean = false;
	// the window has let go of its listeners and its control
	#isReleased: boolean = false;

	constructor(options: FieldWindowOptions)
	{
		this.#options = options;
		this.#popupId = `crm-related-fields-fill-${Text.getRandom().toLowerCase()}`;
	}

	// An open window is not replaced by another field: the focus goes back to it
	static open(options: FieldWindowOptions): FieldWindow
	{
		const current = FieldWindow.#current;
		if (current !== null && current.#popup?.isShown() === true)
		{
			current.#focusInside();

			return current;
		}

		current?.close();
		const fieldWindow = new FieldWindow(options);
		FieldWindow.#current = fieldWindow;
		fieldWindow.#load();

		return fieldWindow;
	}

	close(): void
	{
		if (this.#popup !== null)
		{
			this.#popup.close();
		}
		else if (FieldWindow.#current === this)
		{
			FieldWindow.#current = null;
		}
	}

	// The window opens at once with the placeholder; the descriptors are asked on every open
	#load(): void
	{
		const { dataSource, entityKey } = this.#options;
		this.#show();
		dataSource.loadDescriptors(entityKey)
			.then((descriptors: FieldDescriptor[]) => this.#handleDescriptors(descriptors))
			.catch((reason: unknown) => {
				if (this.#isLive())
				{
					this.#showLoadError(refusalText(reason));
				}
			});
	}

	#handleDescriptors(descriptors: FieldDescriptor[]): void
	{
		if (!this.#isLive())
		{
			return;
		}

		const { fieldName } = this.#options;
		const descriptor = Type.isArray(descriptors)
			? descriptors.find((item: FieldDescriptor) => item.name === fieldName)
			: undefined;
		if (descriptor)
		{
			this.#setDescriptor(descriptor);
			this.#fillControl();
		}
		else
		{
			// the field is removed or hidden since the view was drawn
			this.#showLoadError('');
		}
	}

	#isLive(): boolean
	{
		return FieldWindow.#current === this && this.#popup !== null;
	}

	// The descriptor of the source may be shared: the window works on its own copy
	#setDescriptor(descriptor: FieldDescriptor): void
	{
		this.#descriptor = Runtime.clone(descriptor);
	}

	// The control takes the place of the placeholder; the cursor goes there unless the user has gone to another
	// control of the window meanwhile
	#fillControl(): void
	{
		const popup = this.#popup;
		if (popup === null || this.#bodyNode === null || this.#descriptor === null)
		{
			return;
		}

		const active = document.activeElement;
		const keepFocus = active !== null && popup.getPopupContainer().contains(active) && active !== this.#closeButton;
		const control = this.#createControl(this.#descriptor);
		this.#control = control;
		Dom.remove(this.#loaderNode);
		this.#loaderNode = null;
		Dom.prepend(control.node, this.#bodyNode);
		Dom.attr(this.#bodyNode, 'aria-busy', null);
		this.#saveButton?.setDisabled(this.#isSaveLocked || control.readOnly);
		this.#fitWidth(control);
		this.#adjustPosition();
		if (!keepFocus)
		{
			control.focus();
		}
	}

	// The window wraps its control: a narrow control leaves the window at its lower bound (the reference width goes,
	// field-window.css makes the window as narrow as its content lets), a stretched one keeps the reference width, a
	// wider one widens the window up to the visible area
	#fitWidth(control: FieldControl): void
	{
		const popup = this.#popup;
		if (popup === null || !Dom.hasClass(control.node, NARROW_CONTROL_CLASS))
		{
			return;
		}

		popup.setMinWidth(null);
		Dom.addClass(popup.getPopupContainer(), NARROW_WINDOW_CLASS);
	}

	#createControl(descriptor: FieldDescriptor): FieldControl
	{
		const { valueId } = this.#options;

		return createControl(descriptor, {
			...(Type.isNumber(valueId) ? { valueId } : {}),
			onSaveLock: (locked: boolean): void => this.#setSaveLocked(locked),
		});
	}

	#setSaveLocked(locked: boolean): void
	{
		this.#isSaveLocked = locked;
		this.#saveButton?.setDisabled(locked || this.#control === null || this.#control.readOnly);
	}

	// No descriptor: the placeholder goes, the reason stays in the window and "Save" stays unavailable
	#showLoadError(text: string): void
	{
		if (this.#popup === null)
		{
			return;
		}

		Dom.remove(this.#loaderNode);
		this.#loaderNode = null;
		Dom.attr(this.#bodyNode, 'aria-busy', null);
		this.#showError(text === '' ? phrase('CRM_RELATED_FIELDS_LOAD_ERROR') : text);
	}

	// The markup of the AIR dialog (ui.system.dialog: header, content, footer) in a popup bound to the opener
	#show(): void
	{
		this.#loaderNode = FieldWindow.#createLoader();
		// the live region exists before its text
		this.#errorNode = Dom.create('div', {
			props: { className: 'crm-related-fields-fill-error' },
			attrs: { role: 'alert' },
			style: { display: 'none' },
		});
		const closeButton = this.#createCloseButton();
		this.#closeButton = closeButton;
		const saveButton = FieldWindow.#createButton(
			'CRM_RELATED_FIELDS_SAVE',
			AirButtonStyle.FILLED,
			() => this.#submit(),
		);
		// nothing to save till the control comes
		saveButton.setDisabled(true);
		this.#saveButton = saveButton;
		const cancelButton = FieldWindow.#createButton(
			'CRM_RELATED_FIELDS_CANCEL',
			AirButtonStyle.OUTLINE,
			() => this.close(),
		);
		const footer = Dom.create('footer', {
			props: { className: 'ui-system-dialog__footer' },
			children: [
				Dom.create('div', {
					props: { className: 'ui-system-dialog__center-buttons' },
					children: [saveButton.render(), cancelButton.render()],
				}),
			],
		});
		const body = Dom.create('div', {
			props: { className: 'ui-system-dialog__content' },
			attrs: { 'aria-busy': 'true' },
			children: [this.#loaderNode, this.#errorNode],
		});
		this.#bodyNode = body;
		const content = Dom.create('div', {
			props: { className: 'ui-system-dialog__content-wrapper crm-related-fields-fill' },
			children: [this.#createHeader(closeButton), body, footer],
		});
		Event.bind(content, 'keydown', this.#handleKeyDown);
		this.#contentNode = content;
		this.#fitHeight();

		const anchor = this.#options.returnFocusTo;
		this.#boundTo = isInDocument(anchor) ? anchor : null;
		this.#popup = new Popup({
			id: this.#popupId,
			className: [
				'ui-system-dialog',
				`--bg-${DialogBackground.default}`,
				'crm-related-fields',
				'crm-related-fields-fill-popup',
			].join(' '),
			bindElement: this.#boundTo,
			content,
			noAllPaddings: true,
			contentBackground: 'transparent',
			minWidth: REFERENCE_WIDTH,
			maxWidth: FieldWindow.#getMostWidth(),
			offsetTop: 4,
			closeIcon: false,
			closeByEsc: true,
			// a click outside loses nothing: "Save", "Cancel", the cross or Esc close the window
			autoHide: false,
			// Tab stays in the window in a delivery too, as on a developer installation where popups trap it by default
			focusTrap: true,
			// the visible title names the dialog
			ariaLabelledBy: this.#getTitleId(),
			events: {
				onAfterPopupShow: (): void => this.#focusInside(),
				onPopupClose: (): void => this.#handleClose(),
				// a popup destroyed without a close does not leave the listeners of the window behind
				onPopupDestroy: (): void => this.#release(),
				// the popup emits it with the place it has counted
				onBeforeAdjustPosition: (event: BaseEvent): void => this.#keepInViewport(event as PositionEvent),
			},
		});
		this.#popup.show();
		Event.bind(window, 'resize', this.#handleWindowResize);
		this.#bodyObserver = new ResizeObserver((): void => this.#adjustPosition());
		this.#bodyObserver.observe(body);
	}

	// The window is not higher than the visible area: the header and the footer stay, the body scrolls inside
	#fitHeight(): void
	{
		const height = Math.max(window.innerHeight - 2 * VIEWPORT_MARGIN, 0);
		Dom.style(this.#contentNode, 'max-height', `${height}px`);
	}

	#handleWindowResize = (): void => {
		this.#fitHeight();
		this.#popup?.setMaxWidth(FieldWindow.#getMostWidth());
		this.#adjustPosition();
	};

	// The visible area of the browser window: the narrower of the window and the page without its scrollbar
	static #getVisibleWidth(): number
	{
		return Math.min(window.innerWidth, document.documentElement.clientWidth);
	}

	// The window is not wider than the visible area less VIEWPORT_MARGIN on each side: a wider control scrolls in the
	// body of the window
	static #getMostWidth(): number
	{
		return Math.max(FieldWindow.#getVisibleWidth() - 2 * VIEWPORT_MARGIN, 0);
	}

	// Sideways the window starts at its field. The popup keeps it only in the browser window: a window that would reach
	// the right edge of the visible area is moved back VIEWPORT_MARGIN off it, not past VIEWPORT_MARGIN from the left
	// edge; a window left of the visible area comes into it
	#keepSideways(left: number, width: number): number
	{
		const field = this.#boundTo;
		const start = isInDocument(field) ? field.getBoundingClientRect().left + window.scrollX : left;
		const viewLeft = window.scrollX;
		const viewRight = viewLeft + FieldWindow.#getVisibleWidth();
		if (start + width > viewRight - VIEWPORT_MARGIN)
		{
			return Math.max(viewRight - VIEWPORT_MARGIN - width, viewLeft + VIEWPORT_MARGIN);
		}

		return start < viewLeft ? viewLeft + VIEWPORT_MARGIN : start;
	}

	// The popup places the window under the anchor or above it; with room in the visible area on neither side the
	// window would leave it there: it is moved back, VIEWPORT_MARGIN from the edge of the visible area.
	// The window follows its field: it is kept in the visible area from above and below only while the field is seen -
	// with the field out of view a recount (a resize) would leave the window away from it
	#keepInViewport(event: PositionEvent): void
	{
		const container = this.#popup?.getPopupContainer();
		if (!container)
		{
			return;
		}

		// the popup reads the place back from its event
		// eslint-disable-next-line no-param-reassign
		event.left = this.#keepSideways(event.left, container.offsetWidth);
		if (!this.#isFieldSeen())
		{
			return;
		}

		const height = container.offsetHeight;
		const viewTop = window.scrollY;
		const viewBottom = viewTop + window.innerHeight;
		let top = event.top;
		if (event.top + height > viewBottom)
		{
			top = Math.max(viewBottom - VIEWPORT_MARGIN - height, viewTop + VIEWPORT_MARGIN);
		}
		else if (event.top < viewTop)
		{
			top = viewTop + VIEWPORT_MARGIN;
		}

		// the popup reads the place back from its event
		// eslint-disable-next-line no-param-reassign
		event.top = top;
	}

	// The field of the window is seen at least in part; a window without its field on the page is kept as before
	#isFieldSeen(): boolean
	{
		const field = this.#boundTo;
		if (!isInDocument(field))
		{
			return true;
		}

		const box = field.getBoundingClientRect();

		return box.bottom > 0 && box.top < window.innerHeight;
	}

	#getTitleId(): string
	{
		return `${this.#popupId}-title`;
	}

	#createHeader(closeButton: HTMLElement): HTMLElement
	{
		const { title, fieldName } = this.#options;
		const headline = Headline.render(Type.isStringFilled(title) ? title : fieldName, { size: 'sm' });
		Dom.attr(headline, 'id', this.#getTitleId());

		return Dom.create('header', {
			props: { className: 'ui-system-dialog__header' },
			children: [
				Dom.create('div', { props: { className: 'ui-system-dialog__header-left' }, children: [headline] }),
				closeButton,
			],
		});
	}

	// An AIR button of the footer; the click is bound to its node (a disabled or waiting button gets none)
	static #createButton(textCode: string, style: string, onClick: () => void): Button
	{
		const button = new Button(buttonOptionsOf({
			text: phrase(textCode),
			useAirDesign: true,
			style,
			size: ButtonSize.MEDIUM,
		}));
		Event.bind(button.render(), 'click', onClick);

		return button;
	}

	#createCloseButton(): HTMLElement
	{
		const button = Dom.create('button', {
			props: { className: 'ui-system-dialog__header-close-btn', type: 'button' },
			attrs: { 'aria-label': phrase('CRM_RELATED_FIELDS_WINDOW_CLOSE_ARIA') },
			// the button is named by its label, the icon is not read out
			children: [
				Dom.create('div', { props: { className: 'ui-icon-set --cross-l' }, attrs: { 'aria-hidden': 'true' } }),
			],
		});
		Event.bind(button, 'click', (): void => this.close());

		return button;
	}

	// A short state of the loading: the line of the kit skeleton in place of the field; CSS shows it after 150 ms
	static #createLoader(): HTMLElement
	{
		return Dom.create('div', {
			props: { className: 'crm-related-fields-loader' },
			attrs: { role: 'progressbar', 'aria-label': phrase('CRM_RELATED_FIELDS_LOADING_ARIA') },
			children: [Line(LOADER_BAR_WIDTH, LOADER_BAR_HEIGHT, LOADER_BAR_RADIUS)],
		});
	}

	// The keyboard stays in the window: the control, or the cross while the field is loading or cannot be changed
	#focusInside(): void
	{
		if (this.#control !== null && !this.#control.readOnly)
		{
			this.#control.focus();
		}
		else
		{
			this.#closeButton?.focus();
		}
	}

	// Enter saves only from a field of a single-line control, Ctrl/Cmd+Enter - from a multi-line one too;
	// on a button Enter is the action of the button, an Enter the control takes (a pick in a selector) is its own
	#handleKeyDown = (event: KeyboardEvent): void => {
		const control = this.#control;
		const target = event.target;
		if (
			event.key !== 'Enter'
			|| event.isComposing
			|| event.defaultPrevented
			|| control === null
			|| !Type.isElementNode(target)
		)
		{
			return;
		}

		const element = target as HTMLElement;
		if (!control.node.contains(element))
		{
			return;
		}

		const isSave = element.tagName === 'TEXTAREA'
			? event.ctrlKey || event.metaKey
			: control.singleLine && SINGLE_LINE_FIELDS.has(element.tagName);
		if (isSave)
		{
			event.preventDefault();
			this.#submit();
		}
	};

	#submit(): void
	{
		const control = this.#control;
		if (this.#isSaving || this.#isSaveLocked || control === null || control.readOnly)
		{
			return;
		}

		this.#showError('');
		// the value as it was: nothing is written (the requisite would get the same address again)
		if (Type.isFunction(control.isUnchanged) && control.isUnchanged())
		{
			this.close();

			return;
		}

		this.#isSaving = true;
		this.#saveButton?.setWaiting(true);
		const { dataSource, entityKey, fieldName, valueId } = this.#options;
		// a new multifield value is found by the ID the source gives it
		const knownIds = Type.isNumber(valueId) ? [] : this.#getValueIds(this.#findEntity());
		dataSource.saveField(entityKey, { [fieldName]: control.getValue() })
			.then((entity: RelatedEntity) => this.#handleSaved(entity, knownIds))
			.catch((reason: unknown) => this.#handleSaveError(reason));
	}

	#findEntity(): RelatedEntity | null
	{
		const { dataSource, entityKey } = this.#options;

		return dataSource.getEntities().find((entity: RelatedEntity) => entity.key === entityKey) ?? null;
	}

	#getValueIds(entity: RelatedEntity | null | undefined): number[]
	{
		const multifields: unknown = Type.isPlainObject(entity) ? entity.multifields : null;
		const list: unknown = Type.isPlainObject(multifields)
			? (multifields as Record<string, unknown>)[this.#options.fieldName]
			: null;

		return Type.isArray(list) ? (list as MultifieldValue[]).map((item: MultifieldValue) => item.id) : [];
	}

	// The live view of the entity is redrawn, not the one that opened the window: it may be gone after a reload
	#handleSaved(entity: RelatedEntity, knownIds: number[]): void
	{
		this.#isSaving = false;
		this.#isSaved = true;
		this.close();

		const view = FieldsView.findLive(this.#options.entityKey);
		view?.refresh();
		this.#focusAfterSave(view, this.#getSavedValueId(entity, knownIds));
	}

	#getSavedValueId(entity: RelatedEntity, knownIds: number[]): number | undefined
	{
		const { valueId } = this.#options;
		if (Type.isNumber(valueId))
		{
			return valueId;
		}

		return this.#getValueIds(entity).find((id: number) => !knownIds.includes(id));
	}

	// Keyboard users stay in the block: the row of the value, "+ Add information", the name, the opener
	#focusAfterSave(view: FieldsView | null, valueId: number | undefined): void
	{
		const { fieldName, returnFocusTo } = this.#options;
		const nodes = view === null
			? []
			: [view.getRowNode(fieldName, valueId), view.getAddInfoNode(), view.getNameNode()];
		[...nodes, returnFocusTo].some((node: HTMLElement | null) => focusNode(node));
	}

	// A refusal: the reasons in the window, the typed value stays, the cursor goes back to the control
	#handleSaveError(reason: unknown): void
	{
		this.#isSaving = false;
		if (this.#popup === null)
		{
			return;
		}

		this.#saveButton?.setWaiting(false);
		const text = refusalText(reason);
		this.#showError(text === '' ? phrase('CRM_RELATED_FIELDS_SAVE_ERROR') : text);
		this.#control?.focus();
	}

	#showError(text: string): void
	{
		if (this.#errorNode === null)
		{
			return;
		}

		this.#errorNode.textContent = text;
		Dom.style(this.#errorNode, 'display', text === '' ? 'none' : null);
		this.#adjustPosition();
	}

	// The opener, then the row of the field, "+ Add information" and the name in the live view of the entity:
	// a redraw of the view under the window (refresh(), editor.reload()) takes the opener off the page
	#getAnchors(): Array<HTMLElement | null>
	{
		const { entityKey, fieldName, valueId, returnFocusTo } = this.#options;
		const view = FieldsView.findLive(entityKey);
		const nodes = view === null
			? []
			: [view.getRowNode(fieldName, valueId), view.getAddInfoNode(), view.getNameNode()];

		return [returnFocusTo, ...nodes];
	}

	// The window follows the live anchor: placed by a node off the page, it would go into a corner of the screen
	#adjustPosition(): void
	{
		const popup = this.#popup;
		if (popup === null)
		{
			return;
		}

		const anchor = this.#getAnchors().find((node: HTMLElement | null) => isInDocument(node)) ?? null;
		if (anchor !== null && anchor !== this.#boundTo)
		{
			popup.setBindElement(anchor);
			this.#boundTo = anchor;
		}

		// the anchor stands still while the window grows: the position is counted anew all the same
		popup.adjustPosition({ forceBindPosition: true });
	}

	// The window lets go of the resize of the browser window, of the observer of its body and of its control: on a
	// close, and on a destroy of its popup without a close; the destroy that follows a close lets go of nothing twice
	#release(): void
	{
		if (this.#isReleased)
		{
			return;
		}

		this.#isReleased = true;
		this.#popup = null;
		Event.unbind(window, 'resize', this.#handleWindowResize);
		this.#bodyObserver?.disconnect();
		this.#bodyObserver = null;
		this.#control?.destroy();
		if (FieldWindow.#current === this)
		{
			FieldWindow.#current = null;
		}
	}

	#handleClose(): void
	{
		const popup = this.#popup;
		this.#release();

		// back to the opener when nothing is saved, or to the node of the field in the live view when the opener is
		// off the page: a save moves the focus into the redrawn view
		if (!this.#isSaved)
		{
			this.#getAnchors().some((node: HTMLElement | null) => focusNode(node));
		}

		if (popup !== null)
		{
			setTimeout(() => popup.destroy(), 0);
		}
	}
}
