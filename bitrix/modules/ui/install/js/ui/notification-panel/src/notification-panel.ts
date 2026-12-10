import { Type, Dom, Tag, Text, Loc } from 'main.core';
import { type Icon } from 'ui.icon-set.api.core';
import { EventEmitter } from 'main.core.events';
import { type Popup, PopupWindowManager } from 'main.popup';
import 'ui.design-tokens';
import './style.css';

export type NotificationPanelOptions = {
	id?: string | null;
	styleClass?: string | null;
	content?: string | HTMLElement;
	textColor?: string | null;
	crossColor?: string | null;
	backgroundColor?: string | null;
	leftIcon?: Icon | null;
	rightButtons?: {
		renderTo(container: HTMLElement): void;
	}[] | null;
	showCloseIcon?: boolean | null;
	zIndex?: number | null;
	events?: {
		onShow?: (() => void) | null;
		onHide?: (() => void) | null;
		onHideByButton?: (() => void) | null;
	} | null;
};

export class NotificationPanel extends EventEmitter
{
	#content: HTMLElement | null = null;
	#popup: Popup | null = null;
	#container: HTMLElement | null = null;
	options: NotificationPanelOptions;

	constructor(options: NotificationPanelOptions)
	{
		super();
		this.setEventNamespace('UI:NotificationPanel');
		this.options = { ...this.getDefaultOptions(), ...(Type.isPlainObject(options) ? options : {}) };
		this.options.id ??= Text.getRandom();
	}

	getDefaultOptions(): NotificationPanelOptions
	{
		return {
			styleClass: '',
			backgroundColor: '#F2FEE2',
			textColor: null,
			crossColor: null,
			leftIcon: null,
			rightButtons: [],
			showCloseIcon: true,
			zIndex: null,
			events: {},
		};
	}

	getContainer(): HTMLElement
	{
		if (this.#container)
		{
			return this.#container;
		}

		this.#container = Tag.render<HTMLElement>`
			<div class="ui-notification-panel__container">
				${this.getContent()}
			</div>
		`;

		return this.#container;
	}

	getButtonsContainer(buttons: NonNullable<NotificationPanelOptions['rightButtons']>): HTMLElement
	{
		const buttonsContainer = Tag.render`<div class="ui-notification-panel__buttons-container"></div>`;

		buttons.forEach((button) => {
			button.renderTo(buttonsContainer);
		});

		return buttonsContainer;
	}

	getContent(): HTMLElement
	{
		if (this.#content)
		{
			return this.#content;
		}

		this.#content = Tag.render<HTMLElement>`<div class="ui-notification-panel__content"></div>`;

		if (this.options.leftIcon)
		{
			this.options.leftIcon.size = 28;
			this.options.leftIcon.renderTo(this.#content);
			Dom.append(Tag.render`<div class="ui-notification-panel__left-icon-divider"></div>`, this.#content);
		}

		if (Type.isElementNode(this.options.content))
		{
			Dom.append(this.options.content, this.#content);
		}
		else if (Type.isString(this.options.content))
		{
			const textColor = this.options.textColor;
			Dom.append(
				Tag.render`<div class="ui-notification-panel__text" ${textColor ? `style="color: ${textColor}"` : ''}>${this.options.content}</div>`,
				this.#content,
			);
		}

		Dom.append(this.getFooter(), this.#content);

		return this.#content;
	}

	getFooter(): HTMLElement
	{
		const footer = Tag.render`<div class="ui-notification-panel__footer"></div>`;

		if (this.options.rightButtons)
		{
			Dom.append(this.getButtonsContainer(this.options.rightButtons), footer);
		}

		if (this.options.showCloseIcon)
		{
			Dom.append(this.getCloseButton(), footer);
		}

		return footer;
	}

	getCloseButton(): HTMLElement
	{
		const crossColor = this.options.crossColor;

		return Tag.render`
			<button
				type="button"
				class="ui-notification-panel__close-button"
				aria-label="${Loc.getMessage('MAIN_POPUP_CLOSE')}"
				onclick="${this.hideByButton.bind(this)}"
				${crossColor ? `style="--ui-icon-set__icon-color: ${crossColor}"` : ''}
			>
				<span class="ui-icon-set --cross-45" aria-hidden="true"></span>
			</button>
		`;
	}

	getPopup(): Popup
	{
		this.#popup ??= PopupWindowManager.create({
			id: this.options.id ?? undefined,
			content: this.getContent(),
			background: this.options.backgroundColor ?? undefined,
			fixed: true,
			bindElement: {
				left: 0,
				top: 0,
			},
			className: `ui-notification-panel__container ${this.options.styleClass}`,
			animation: {
				showClassName: 'ui-notification-panel__show',
				closeClassName: 'ui-notification-panel__hide',
				closeAnimationType: 'transition',
			},
			events: {
				onShow: this.#handlePopupShow.bind(this),
				onClose: this.#handlePopupClose.bind(this),
			},
		});

		return this.#popup;
	}

	show(): void
	{
		const popup = this.getPopup();
		popup.show();

		if (this.options.zIndex)
		{
			popup.getZIndexComponent().setZIndex(this.options.zIndex);
		}
	}

	hide(): void
	{
		this.getPopup().close();
	}

	hideByButton(): void
	{
		this.options.events?.onHideByButton?.();
		this.emit('onHideByButton');
		this.hide();
	}

	#adjustPopupPosition(): void
	{
		const containerWidth = this.getPopup().getPopupContainer().offsetWidth;
		const windowWidth = window.innerWidth;
		const offsetLeft = (windowWidth - containerWidth) / 2;

		this.getPopup().setOffset({
			offsetLeft,
			offsetTop: 0,
		});
	}

	#handlePopupShow(): void
	{
		this.#adjustPopupPosition();
		this.options.events?.onShow?.();
		this.emit('onShow');
	}

	#handlePopupClose(): void
	{
		this.options.events?.onHide?.();
		this.emit('onHide');
	}
}
