import { bind, Dom, Loc, Tag, Type, Event, Runtime } from 'main.core';
import { Popup, PopupManager } from 'main.popup';
import { type MessageBox } from 'ui.dialogs.messagebox';
import { Headline, Text } from 'ui.system.typography';
import { Outline, Icon, IconHoverMode } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import {
	type DialogAnglePositon,
	type DialogButton,
	type DialogCloseConfirmation,
	type DialogEvents,
	type DialogStickPosition,
} from './type';
import { DialogAnglePositions, DialogBackground, aliases, type DialogBackgroundType } from './const';
import { getClosestZIndexElement } from './helpers/get-closest-z-index';

import './css/dialog.css';

type DialogBindElement = Element | { top: number; left: number; };

export type DialogOptions = {
	title?: string;
	subtitle?: string;
	hasCloseButton?: boolean;
	content: HTMLElement;
	leftButtons?: DialogButton[];
	centerButtons?: DialogButton[];
	rightButtons?: DialogButton[];
	hasVerticalPadding?: boolean;
	hasHorizontalPadding?: boolean;
	events?: DialogEvents;
	hasOverlay?: boolean;
	disableScrolling?: boolean;
	closeByEsc?: boolean;
	closeByClickOutside?: boolean;
	closeConfirmation?: DialogCloseConfirmation | null;
	background?: DialogBackgroundType;
	width?: number;

	// stickPosition: ?DialogStickPosition;
	// bindElement?: DialogBindElement;
	// anglePosition?: DialogAnglePositon;
};

export class Dialog extends Event.EventEmitter
{
	#title: string | undefined;
	#subtitle: string | undefined;
	#hasCloseButton: boolean;
	#content: HTMLElement;
	#leftButtons: DialogButton[] = [];
	#rightButtons: DialogButton[] = [];
	#centerButtons: DialogButton[] = [];
	#hasVerticalPadding: boolean;
	#hasHorizontalPadding: boolean;
	#hasOverlay: boolean;
	#width: number | undefined;
	#disableScrolling: boolean | undefined;
	#closeByClickOutside: boolean;
	#closeByEsc: boolean;
	#closeConfirmation: DialogCloseConfirmation | null;
	#confirmationBox: MessageBox | null = null;
	#confirmationLoading: Promise<void> | null = null;
	#dialogBackground: DialogBackgroundType;

	#stickPosition: DialogStickPosition | null | undefined;
	#bindElement: DialogBindElement | null | undefined;
	#anglePosition: DialogAnglePositon | null | undefined;

	#popup: Popup | null | undefined;

	constructor(options: DialogOptions = {} as DialogOptions)
	{
		super(options);

		this.setEventNamespace('UI.System.Dialog');
		this.subscribeFromOptions(options.events ?? {});

		this.#title = options.title;
		this.#subtitle = options.subtitle;
		this.#hasCloseButton = Type.isBoolean(options.hasCloseButton) ? options.hasCloseButton : true;
		this.#content = options.content;
		this.#leftButtons = options.leftButtons ?? [];
		this.#centerButtons = options.centerButtons ?? [];
		this.#rightButtons = options.rightButtons ?? [];
		this.#hasHorizontalPadding = options.hasHorizontalPadding ?? true;
		this.#hasVerticalPadding = options.hasVerticalPadding ?? true;
		this.#hasOverlay = options.hasOverlay === true;
		this.#disableScrolling = options.disableScrolling;
		this.#closeByClickOutside = options.closeByClickOutside ?? true;
		this.#closeByEsc = options.closeByEsc ?? true;
		this.#closeConfirmation = options.closeConfirmation ?? null;
		this.#width = options.width;
		this.#dialogBackground = options.background || DialogBackground.default;

		// this.#stickPosition = options.stickPosition;
		// this.#anglePosition = options.anglePosition;
		// this.#bindElement = options.bindElement;
	}

	static show(options?: DialogOptions): void
	{
		const dialog = new Dialog(options);

		dialog.show();
	}

	subscribeFromOptions(events: { [eventName: string]: Function }): void
	{
		super.subscribeFromOptions(events, aliases);
	}

	show(): void
	{
		this.#getPopup().show();
	}

	hide(): void
	{
		this.#confirmationLoading = null;
		this.#confirmationBox?.close();
		this.#popup?.close();
	}

	setCloseConfirmation(confirmation: DialogCloseConfirmation | null): void
	{
		this.#closeConfirmation = confirmation;
		if (confirmation === null)
		{
			this.#confirmationLoading = null;
		}

		this.#popup?.setAutoHide(confirmation === null && this.#closeByClickOutside);
		this.#popup?.setClosingByEsc(confirmation === null && this.#closeByEsc);
		this.#unbindCloseConfirmationEvents();
		if (this.#popup?.isShown())
		{
			this.#bindCloseConfirmationEvents();
		}
	}

	requestClose(): void
	{
		this.#requestClose();
	}

	#requestClose(): void
	{
		if (this.#closeConfirmation === null || this.#closeConfirmation.shouldConfirm?.() === false)
		{
			this.hide();

			return;
		}

		if (this.#confirmationBox || this.#confirmationLoading)
		{
			return;
		}

		const confirmation = this.#closeConfirmation;
		const loading = Runtime.loadExtension('ui.dialogs.messagebox')
			.then((extension: unknown) => {
				if (this.#confirmationLoading !== loading)
				{
					return;
				}

				const { MessageBox } = extension as typeof import('ui.dialogs.messagebox');
				this.#confirmationBox = MessageBox.confirm(
					confirmation.message ?? Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_MESSAGE') as string,
					confirmation.title ?? Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_TITLE'),
					() => {
						this.hide();

						return true;
					},
					confirmation.confirmCaption ?? Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_CONFIRM'),
					() => true,
					confirmation.cancelCaption ?? Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_CANCEL'),
				);
				const popup = this.#confirmationBox.getPopupWindow();
				popup.setClosingByEsc(true);
				popup.subscribeOnce('onClose', () => {
					this.#confirmationBox = null;
				});
			})
			.finally(() => {
				if (this.#confirmationLoading === loading)
				{
					this.#confirmationLoading = null;
				}
			});
		this.#confirmationLoading = loading;
	}

	#bindCloseConfirmationEvents(): void
	{
		if (this.#closeConfirmation === null)
		{
			return;
		}

		if (this.#closeByEsc)
		{
			Event.bind(window, 'keyup', this.#handleCloseByEsc, true);
		}

		if (this.#closeByClickOutside)
		{
			Event.bind(document, 'click', this.#handleClickOutside, true);
		}
	}

	#unbindCloseConfirmationEvents(): void
	{
		Event.unbind(window, 'keyup', this.#handleCloseByEsc, true);
		Event.unbind(document, 'click', this.#handleClickOutside, true);
	}

	#handleCloseByEsc = (event: KeyboardEvent): void => {
		const dialogPopup = this.#getPopup();
		if (event.key !== 'Escape' || PopupManager.getPopups().some((popup) => (
			popup !== dialogPopup && popup.isShown() && popup.getZindex() >= dialogPopup.getZindex()
		)))
		{
			return;
		}

		event.stopPropagation();
		this.#requestClose();
	};

	#handleClickOutside = (event: MouseEvent): void => {
		if (event.button === 0 && this.#isClickOutside(event, this.#getPopup()))
		{
			this.#requestClose();
		}
	};

	#isClickOutside(event: MouseEvent, popup: Popup): boolean
	{
		const target = event.target;

		return Type.isElementNode(target)
			&& !target.closest('.ui-system-dialog')
			&& getClosestZIndexElement(target) <= popup.getZindex();
	}

	setTitle(title: string): void
	{
		this.#title = title;

		if (this.#popup)
		{
			this.#updatePopupContent();
		}
	}

	setSubtitle(subtitle: string): void
	{
		this.#subtitle = subtitle;

		if (this.#popup)
		{
			this.#updatePopupContent();
		}
	}

	setContent(content: HTMLElement): void
	{
		this.#content = content;

		if (this.#popup)
		{
			this.#updatePopupContent();
		}
	}

	setLeftButtons(buttons: DialogButton[]): void
	{
		this.#leftButtons = buttons;

		if (this.#popup)
		{
			this.#updatePopupContent();
		}
	}

	setCenterButtons(buttons: DialogButton[]): void
	{
		this.#centerButtons = buttons;

		if (this.#popup)
		{
			this.#updatePopupContent();
		}
	}

	setRightButtons(buttons: DialogButton[]): void
	{
		this.#rightButtons = buttons;

		if (this.#popup)
		{
			this.#updatePopupContent();
		}
	}

	#createPopup(): Popup
	{
		const popup = new Popup({
			noAllPaddings: true,
			className: this.#getPopupClassName(),
			closeIcon: false,
			content: this.#renderPopupContent(),
			events: {
				onShow: () => {
					this.#bindCloseConfirmationEvents();
					this.#adjustDialogPosition();
					if (this.#disableScrolling)
					{
						Dom.addClass(document.body, 'ui-system-dialog__disable-scrolling');
					}
					this.emit('onShow');
				},
				onAfterShow: () => {
					this.#adjustDialogPosition();
					this.emit('onAfterShow');
				},
				onClose: () => {
					this.#unbindCloseConfirmationEvents();
					this.#confirmationBox?.close();
					this.#adjustDialogPosition();
					if (this.#disableScrolling)
					{
						Dom.removeClass(document.body, 'ui-system-dialog__disable-scrolling');
					}
					this.emit('onHide');
				},
				onAfterClose: () => {
					this.#adjustDialogPosition();
					// The popup is not cacheable and is destroyed right after this event:
					// drop it first so that show() from an onAfterHide handler builds a new one.
					this.#popup = null;
					this.emit('onAfterHide');
				},
				onDestroy: () => {
					if (this.#popup === popup)
					{
						this.#unbindCloseConfirmationEvents();
						this.#popup = null;
					}
				},
			},
			borderRadius: this.#getPopupBorderRadius(),
			minWidth: this.#width,
			maxWidth: this.#width,
			overlay: this.#hasOverlay ? {
				backgroundColor: 'rgba(0, 32, 78, 0.46)',
				opacity: 100,
			} : undefined,
			autoHideHandler: (event: MouseEvent): boolean => this.#isClickOutside(event, popup),
			autoHide: this.#closeConfirmation === null && this.#closeByClickOutside,
			closeByEsc: this.#closeConfirmation === null && this.#closeByEsc,
			cacheable: false,

			// bindElement: this.#getCalculatedBindElement(),
		});

		return popup;
	}

	#getPopup(): Popup
	{
		if (!this.#popup)
		{
			this.#popup = this.#createPopup();
		}

		return this.#popup;
	}

	#updatePopupContent(): void
	{
		this.#popup?.setContent(this.#renderPopupContent());
	}

	#renderPopupContent(): HTMLElement
	{
		return Tag.render`
			<div class="ui-system-dialog__content-wrapper">
				${this.#renderDialogHeader()}
				${this.#renderDialogContent()}
				${this.#renderDialogFooter()}
			</div>
		`;
	}

	#renderDialogHeader(): HTMLElement
	{
		return Tag.render`
			<header class="ui-system-dialog__header">
				<div class="ui-system-dialog__header-left">
					${this.#title ? Headline.render(this.#title, { size: 'md' }) : ''}
					${this.#subtitle ? Text.render(this.#subtitle, { size: 'xs', className: 'ui-system-dialog__subtitle' }) : ''}
				</div>
				${this.#hasCloseButton ? this.#renderCloseButton() : ''}
			</header>
		`;
	}

	#renderCloseButton(): HTMLButtonElement
	{
		const icon = new Icon({
			icon: Outline.CROSS_L,
			size: 24,
			hoverMode: IconHoverMode.DEFAULT,
		});

		// The phrase comes with main.popup, which the dialog is built on.
		const btn = Tag.render`
			<button
				type="button"
				class="ui-system-dialog__header-close-btn"
				aria-label="${Loc.getMessage('MAIN_POPUP_CLOSE')}"
			>${icon.render()}</button>
		` as HTMLButtonElement;

		bind(btn, 'click', () => {
			this.#requestClose();
		});

		return btn;
	}

	#renderDialogContent(): HTMLElement
	{
		const classes = ['ui-system-dialog__content'];

		if (this.#hasHorizontalPadding === false)
		{
			classes.push('--rm-horizontal');
		}

		if (this.#hasVerticalPadding === false)
		{
			classes.push('--rm-vertical');
		}

		return Tag.render`<div class="${classes.join(' ')}">${this.#content}</div>`;
	}

	#renderDialogFooter(): HTMLElement
	{
		return Tag.render`
			<footer class="ui-system-dialog__footer">
				${this.#renderLeftButtons(this.#leftButtons)}
				${this.#renderCenterButtons(this.#centerButtons)}
				${this.#renderRightButtons(this.#rightButtons)}
			</footer>
		`;
	}

	#renderLeftButtons(buttons: DialogButton[]): HTMLElement
	{
		const container = Tag.render`<div class="ui-system-dialog__left-buttons"></div>`;

		buttons.forEach((button) => {
			Dom.append(button.render(), container);
		});

		return container;
	}

	#renderCenterButtons(buttons: DialogButton[]): HTMLElement
	{
		const container = Tag.render`<div class="ui-system-dialog__center-buttons"></div>`;

		buttons.forEach((button) => {
			Dom.append(button.render(), container);
		});

		return container;
	}

	#renderRightButtons(buttons: DialogButton[]): HTMLElement
	{
		const container = Tag.render`<div class="ui-system-dialog__right-buttons"></div>`;

		buttons.forEach((button) => {
			Dom.append(button.render(), container);
		});

		return container;
	}

	#getPopupBorderRadius(): string
	{
		if (this.#stickPosition === 'top')
		{
			return '0 0 18px 18px';
		}

		if (this.#stickPosition === 'right')
		{
			return '18ox 0 0 18px';
		}

		if (this.#stickPosition === 'bottom')
		{
			return '18px 18px 0 0';
		}

		if (this.#stickPosition === 'left')
		{
			return '18px 0 0 18px';
		}

		return '18px 18px 18px 18px';
	}

	#getCalculatedBindElement(): DialogBindElement | null | undefined
	{
		if (!this.#bindElement)
		{
			return null;
		}

		if (Type.isPlainObject(this.#bindElement) && 'top' in this.#bindElement && 'left' in this.#bindElement)
		{
			return this.#bindElement;
		}

		if (Type.isDomNode(this.#bindElement) && this.#anglePosition)
		{
			const { width = 0, height = 0 } = Dom.getPosition(this.#popup?.getPopupContainer() as HTMLElement);

			return this.#calculateAnglePosition(this.#bindElement as HTMLElement, this.#anglePosition, width, height);
		}

		return this.#bindElement;
	}

	#calculateAnglePosition(
		element: HTMLElement,
		anglePosition: DialogAnglePositon,
		popupWidth: number,
		popupHeight: number,
	): { top: number; left: number }
	{
		const elementPosition = Dom.getPosition(element);
		const { left, top, width, height } = elementPosition;

		const angleWidth = 16;
		const angleHeight = 8;
		const angleOffset = 30;

		switch (anglePosition)
		{
			case DialogAnglePositions.topLeft:
				return {
					top: top + height + popupHeight + angleHeight,
					left: left + (width - angleWidth) / 2 - angleOffset,
				};

			case DialogAnglePositions.topCenter:
				return {
					top: top + height + popupHeight + angleHeight * 2,
					left: left - (width / 2) - angleOffset - angleWidth / 2,
				};

			case DialogAnglePositions.topRight:
				return {
					top: top + height + popupHeight + angleHeight * 2,
					left: left - popupWidth + width / 2 + angleOffset + angleWidth / 2,
				};

			case DialogAnglePositions.rightTop:
				return {
					top: top + (height / 2) - angleOffset - angleWidth / 2,
					left: left - popupWidth - angleHeight,
				};

			case DialogAnglePositions.rightCenter:
				return {
					top: top + (height / 2) - popupHeight / 2,
					left: left - popupWidth - angleHeight,
				};

			case DialogAnglePositions.rightBottom:
				return {
					top: top + (height / 2) - popupHeight + angleOffset + angleWidth / 2,
					left: left - popupWidth - angleHeight,
				};

			case DialogAnglePositions.bottomLeft:
				return {
					top: top - popupHeight - angleHeight,
					left: left + (width / 2) - angleOffset - angleWidth / 2,
				};

			case DialogAnglePositions.bottomCenter:
				return {
					top: top - popupHeight - angleHeight,
					left: left - (width / 2) - angleOffset - angleWidth / 2,
				};

			case DialogAnglePositions.bottomRight:
				return {
					top: top - popupHeight - angleHeight,
					left: left - popupWidth + width / 2 + angleOffset + angleWidth / 2,
				};

			case DialogAnglePositions.leftTop:
				return {
					top: top + (height / 2) - angleOffset - angleWidth / 2,
					left: left + width + angleHeight,
				};

			case DialogAnglePositions.leftCenter:
				return {
					top: top + (height / 2) - popupHeight / 2,
					left: left + width + angleHeight,
				};

			case DialogAnglePositions.leftBottom:
				return {
					top: top + (height / 2) - popupHeight + angleOffset + angleWidth / 2,
					left: left + width + angleHeight,
				};

			default:
				return {
					top: top + (height / 2),
					left: left + (width / 2),
				};
		}
	}

	#getPopupClassName(): string
	{
		const classes = ['ui-system-dialog'];

		if (this.#anglePosition)
		{
			classes.push('popup-window-with-angle');

			const angleClass = this.#anglePosition
				.replaceAll(/([A-Z])/g, '-$1')
				.toLowerCase();

			classes.push(`popup-window-angle-${angleClass}`);
		}

		classes.push(`--bg-${this.#dialogBackground}`);

		return classes.join(' ');
	}

	#adjustDialogPosition(): void
	{
		if (this.#popup)
		{
			this.#popup.setBindElement(this.#getCalculatedBindElement());

			this.#popup.adjustPosition();
		}
	}
}
