import { Type, Loc, Cache } from 'main.core';
import { Popup, type PopupOptions } from 'main.popup';
import {
	AirButtonStyle,
	Button,
	ButtonColor,
	ButtonSize,
	CancelButton,
	type AirButtonStyleValue,
} from 'ui.buttons';

import MessageBoxButtons, { type MessageBoxButtonsValue } from './messageboxbuttons';
import { type MessageBoxCallback, type MessageBoxMessage, type MessageBoxOptions } from './types';

/** The class a static factory is called on: MessageBox itself or a subclass. */
type MessageBoxFactory<T extends MessageBox> = {
	new (options?: MessageBoxOptions): T;
	create<U extends MessageBox>(this: new (options?: MessageBoxOptions) => U, options?: MessageBoxOptions): U;
};

/**
 * Tells the forms (message, title, callback, caption, ...) and (message, callback, caption, ...) apart.
 * After an empty first argument (null or undefined) the first given argument decides:
 * with a title callbacks take the odd positions, captions the even ones and the air design flag the fifth.
 */
function hasTitleArgument(args: unknown[]): boolean
{
	if (!Type.isNil(args[0]))
	{
		return Type.isString(args[0]);
	}

	for (let index = 1; index < args.length; index++)
	{
		const arg = args[index];
		if (Type.isFunction(arg))
		{
			return index % 2 === 1;
		}

		if (Type.isString(arg))
		{
			return index % 2 === 0;
		}

		if (Type.isBoolean(arg))
		{
			return index === 5;
		}
	}

	return true;
}

type Thenable = {
	then(onFulfilled: (value: unknown) => void, onRejected: (reason: unknown) => void): unknown;
};

/** A Promise, a BX.Promise or any other object with a then method. */
function isThenable(value: unknown): value is Thenable
{
	return Type.isObject(value) && Type.isFunction(Reflect.get(value, 'then'));
}

function subscribe(
	thenable: Thenable,
	onFulfilled: (value: unknown) => void,
	onRejected: (reason: unknown) => void,
): unknown
{
	return thenable.then(onFulfilled, onRejected);
}

/**
 * @namespace {BX.UI.Dialogs}
 */
export default class MessageBox
{
	popupWindow: Popup | null = null;
	title: string | null = null;
	message: MessageBoxMessage | null = null;
	modal: boolean = true;
	popupOptions: PopupOptions = {};
	minWidth: number = 300;
	minHeight: number = 130;
	maxWidth: number = 400;
	buttons: Button[] = [];
	mediumButtonSize: boolean = false;
	cacheable: boolean = false;
	useAirDesign: boolean = true;
	useWideButtons: boolean = true;
	cache: InstanceType<typeof Cache.MemoryCache>;

	okCallback: MessageBoxCallback | null = null;
	cancelCallback: MessageBoxCallback | null = null;
	yesCallback: MessageBoxCallback | null = null;
	noCallback: MessageBoxCallback | null = null;

	#cancelLayoutStyle: string | null | undefined = null;
	#isAirDesignAsked: boolean = false;
	#hasConsumerCancelStyle: boolean = false;
	#isLayoutCancelRequest: boolean = false;

	constructor(options: MessageBoxOptions = {})
	{
		options = Type.isPlainObject(options) ? options : {};
		this.popupOptions = Type.isPlainObject(options.popupOptions) ? { ...options.popupOptions } : {};

		this.cache = new Cache.MemoryCache();
		this.handleButtonClick = this.handleButtonClick.bind(this);

		this.modal = options.modal !== false;
		this.cacheable = options.cacheable === true;

		this.setTitle(options.title);
		this.setMessage(options.message);

		this.setOkCallback(options.onOk);
		this.setCancelCallback(options.onCancel);
		this.setYesCallback(options.onYes);
		this.setNoCallback(options.onNo);
		// The air design is on unless the consumer turns it off explicitly.
		this.useAirDesign = options.useAirDesign !== false;
		this.#isAirDesignAsked = options.useAirDesign === true;
		this.useWideButtons = this.useAirDesign;

		if (Type.isBoolean(options.mediumButtonSize))
		{
			this.mediumButtonSize = options.mediumButtonSize;
		}
		else if (this.getTitle() !== null)
		{
			this.mediumButtonSize = true;
		}

		if (this.getTitle() !== null && Type.isUndefined(this.popupOptions.closeIcon))
		{
			this.popupOptions.closeIcon = true;
		}

		if (this.isMediumButtonSize())
		{
			this.minWidth = 400;
			this.minHeight = 200;
			this.maxWidth = 420;
		}

		this.minWidth = Type.isNumber(options.minWidth) ? options.minWidth : this.minWidth;
		this.minHeight = Type.isNumber(options.minHeight) ? options.minHeight : this.minHeight;
		this.maxWidth = Type.isNumber(options.maxWidth) ? options.maxWidth : this.maxWidth;

		this.setOkCaption(options.okCaption);
		this.setCancelCaption(options.cancelCaption);
		this.setYesCaption(options.yesCaption);
		this.setNoCaption(options.noCaption);

		this.setButtons(options.buttons);
	}

	/**
	 * @example
	 * BX.UI.Dialogs.MessageBox.alert('Message');
	 * BX.UI.Dialogs.MessageBox.alert('Message', (messageBox, button, event) => {});
	 * BX.UI.Dialogs.MessageBox.alert('Message', (messageBox, button, event) => {}, 'Proceed');
	 * BX.UI.Dialogs.MessageBox.alert('Message', 'Title');
	 * BX.UI.Dialogs.MessageBox.alert('Message', 'Title', (messageBox, button, event) => {});
	 * BX.UI.Dialogs.MessageBox.alert('Message', 'Title', (messageBox, button, event) => {}, 'Proceed');
	 * BX.UI.Dialogs.MessageBox.alert('Message', null, 'Proceed');
	 */
	static alert<T extends MessageBox>(
		this: MessageBoxFactory<T>,
		message: MessageBoxMessage,
		okCallback?: MessageBoxCallback<T> | null,
		okCaption?: string | null,
	): T;
	static alert<T extends MessageBox>(
		this: MessageBoxFactory<T>,
		message: MessageBoxMessage,
		title: string | null | undefined,
		okCallback?: MessageBoxCallback<T> | null,
		okCaption?: string | null,
	): T;
	static alert<T extends MessageBox>(this: MessageBoxFactory<T>, message: MessageBoxMessage, ...args: unknown[]): T
	{
		let title: string | null = null;
		let okCallback: MessageBoxCallback | null = null;
		let okCaption: string | null = null;

		if (args.length > 0)
		{
			if (hasTitleArgument(args))
			{
				[title, okCallback, okCaption] = args as [string | null, MessageBoxCallback | null, string | null];
			}
			else
			{
				[okCallback, okCaption] = args as [MessageBoxCallback | null, string | null];
			}
		}

		const messageBox = this.create({
			message,
			title,
			popupOptions: {
				closeByEsc: true,
			},
			okCaption,
			onOk: okCallback,
			buttons: MessageBoxButtons.OK,
		});
		messageBox.show();

		return messageBox;
	}

	/**
	 * @example
	 * BX.UI.Dialogs.MessageBox.confirm('Message');
	 * BX.UI.Dialogs.MessageBox.confirm('Message', () => {});
	 * BX.UI.Dialogs.MessageBox.confirm('Message', () => {}, 'Proceed');
	 * BX.UI.Dialogs.MessageBox.confirm('Message', () => {}, 'Proceed', () => {});
	 * BX.UI.Dialogs.MessageBox.confirm('Message', () => {}, 'Proceed', () => {}, 'Cancel');
	 * BX.UI.Dialogs.MessageBox.confirm('Message', 'Title');
	 * BX.UI.Dialogs.MessageBox.confirm('Message', 'Title', () => {});
	 * BX.UI.Dialogs.MessageBox.confirm('Message', 'Title', () => {}, 'Proceed', () => {});
	 * BX.UI.Dialogs.MessageBox.confirm('Message', 'Title', () => {}, 'Proceed', () => {}, 'Cancel');
	 * BX.UI.Dialogs.MessageBox.confirm('Message', 'Title', () => {}, 'Proceed', () => {}, 'Cancel', true);
	 */
	static confirm<T extends MessageBox>(
		this: MessageBoxFactory<T>,
		message: MessageBoxMessage,
		okCallback?: MessageBoxCallback<T> | null,
		okCaption?: string | null,
		cancelCallback?: MessageBoxCallback<T> | null,
		cancelCaption?: string | null,
		useAirDesign?: boolean,
	): T;
	static confirm<T extends MessageBox>(
		this: MessageBoxFactory<T>,
		message: MessageBoxMessage,
		title: string | null | undefined,
		okCallback?: MessageBoxCallback<T> | null,
		okCaption?: string | null,
		cancelCallback?: MessageBoxCallback<T> | null,
		cancelCaption?: string | null,
		useAirDesign?: boolean,
	): T;
	static confirm<T extends MessageBox>(
		this: MessageBoxFactory<T>,
		message: MessageBoxMessage,
		...args: unknown[]
	): T
	{
		type Tail = [
			MessageBoxCallback | null,
			string | null,
			MessageBoxCallback | null,
			string | null,
			boolean | undefined,
		];

		let title: string | null = null;
		let okCallback: MessageBoxCallback | null = null;
		let okCaption: string | null = null;
		let cancelCallback: MessageBoxCallback | null = null;
		let cancelCaption: string | null = null;
		let useAirDesign: boolean | undefined;

		if (args.length > 0)
		{
			if (hasTitleArgument(args))
			{
				[title, okCallback, okCaption, cancelCallback, cancelCaption, useAirDesign] = (
					args as [string | null, ...Tail]
				);
			}
			else
			{
				[okCallback, okCaption, cancelCallback, cancelCaption, useAirDesign] = args as Tail;
			}
		}

		const messageBox = this.create({
			message,
			title,
			okCaption,
			cancelCaption,
			useAirDesign,
			onOk: okCallback,
			onCancel: cancelCallback,
			buttons: MessageBoxButtons.OK_CANCEL,
		});
		messageBox.show();

		return messageBox;
	}

	static show<T extends MessageBox>(this: MessageBoxFactory<T>, options: MessageBoxOptions = {}): T
	{
		const messageBox = this.create(options);
		messageBox.show();

		return messageBox;
	}

	static create<T extends MessageBox>(
		this: new (options?: MessageBoxOptions) => T,
		options: MessageBoxOptions = {},
	): T
	{
		return new this(options);
	}

	show(): void
	{
		if (this.getPopupWindow().isDestroyed())
		{
			this.popupWindow = null;
		}

		this.getPopupWindow().show();
	}

	close(): void
	{
		this.getPopupWindow().close();
	}

	getPopupWindow(): Popup
	{
		if (this.popupWindow === null)
		{
			const content = this.getMessage();
			const isAir = this.useAirDesign;
			const isContentText = Type.isString(content);

			const classBase = this.isMediumButtonSize()
				? 'ui-message-box ui-message-box-medium-buttons'
				: 'ui-message-box';
			const classAir = isAir ? ' --air' : '';
			const classWithCloser = isAir && this.popupOptions.closeIcon === true ? ' --with-closer' : '';
			// Consumers that ask for the air design explicitly lay out a node message themselves.
			const hasContentPadding = isContentText || !this.#isAirDesignAsked;
			const classContentText = isAir && hasContentPadding ? ' --content-text' : '';

			const classSumm = classBase
				+ classAir
				+ classWithCloser
				+ classContentText;

			this.popupWindow = new Popup({
				bindElement: null,
				className: classSumm,
				content: content ?? undefined,
				titleBar: this.getTitle() ?? undefined,
				minWidth: this.minWidth,
				minHeight: this.minHeight,
				maxWidth: this.maxWidth,
				overlay: this.modal ? { opacity: 20 } : undefined,
				cacheable: this.cacheable,
				closeIcon: false,
				contentBackground: 'transparent',
				padding: 0,
				buttons: this.getButtons(),
				...this.popupOptions,
			});
		}

		return this.popupWindow;
	}

	setMessage(message?: MessageBoxMessage | null): void
	{
		if (Type.isString(message) || Type.isDomNode(message))
		{
			this.message = message;

			if (this.popupWindow !== null)
			{
				this.popupWindow.setContent(message);
			}
		}
	}

	getMessage(): MessageBoxMessage | null
	{
		return this.message;
	}

	setTitle(title?: string | null): void
	{
		if (Type.isString(title))
		{
			this.title = title;

			if (this.popupWindow !== null)
			{
				this.popupWindow.setTitleBar(title);
			}
		}
	}

	getTitle(): string | null
	{
		return this.title;
	}

	setButtons(buttons?: MessageBoxButtonsValue | Button[] | null): void
	{
		if (Type.isArray(buttons))
		{
			this.buttons = buttons;
		}
		else if (Type.isString(buttons))
		{
			this.buttons = this.getButtonsLayout(buttons);
		}

		if (this.popupWindow !== null)
		{
			this.popupWindow.setButtons(this.buttons);
		}
	}

	getButtons(): Button[]
	{
		return this.buttons;
	}

	setOkCaption(caption?: string | null): void
	{
		if (Type.isString(caption))
		{
			this.getOkButton().setText(caption);
		}
	}

	setCancelCaption(caption?: string | null): void
	{
		if (Type.isString(caption))
		{
			this.getCancelButton().setText(caption);
		}
	}

	setYesCaption(caption?: string | null): void
	{
		if (Type.isString(caption))
		{
			this.getYesButton().setText(caption);
		}
	}

	setNoCaption(caption?: string | null): void
	{
		if (Type.isString(caption))
		{
			this.getNoButton().setText(caption);
		}
	}

	setOkCallback(fn?: MessageBoxCallback | null): void
	{
		if (Type.isFunction(fn))
		{
			this.okCallback = fn;
		}
	}

	setCancelCallback(fn?: MessageBoxCallback | null): void
	{
		if (Type.isFunction(fn))
		{
			this.cancelCallback = fn;
		}
	}

	setYesCallback(fn?: MessageBoxCallback | null): void
	{
		if (Type.isFunction(fn))
		{
			this.yesCallback = fn;
		}
	}

	setNoCallback(fn?: MessageBoxCallback | null): void
	{
		if (Type.isFunction(fn))
		{
			this.noCallback = fn;
		}
	}

	isMediumButtonSize(): boolean
	{
		return this.mediumButtonSize;
	}

	getOkButton(): Button
	{
		return this.cache.remember('okBtn', () => {
			return new Button({
				id: MessageBoxButtons.OK,
				size: this.isMediumButtonSize() ? ButtonSize.MEDIUM : ButtonSize.SMALL,
				color: ButtonColor.PRIMARY,
				text: Loc.getMessage('UI_MESSAGE_BOX_OK_CAPTION'),
				events: {
					click: this.handleButtonClick
				},
				useAirDesign: this.useAirDesign,
				wide: this.useWideButtons,
			});
		});
	}

	getCancelButton(options?: { style?: AirButtonStyleValue }): Button
	{
		const button = this.cache.remember('cancelBtn', () => {
			// The style a layout gives by default; any other style is the consumer's choice.
			this.#cancelLayoutStyle = AirButtonStyle.OUTLINE;

			return new CancelButton({
				id: MessageBoxButtons.CANCEL,
				size: this.isMediumButtonSize() ? ButtonSize.MEDIUM : ButtonSize.SMALL,
				text: Loc.getMessage('UI_MESSAGE_BOX_CANCEL_CAPTION'),
				events: {
					click: this.handleButtonClick,
				},
				useAirDesign: this.useAirDesign,
				wide: this.useWideButtons,
				style: AirButtonStyle.OUTLINE,
			});
		});

		const style = options?.style;
		if (!style)
		{
			return button;
		}

		if (this.#isLayoutCancelRequest)
		{
			this.#applyLayoutCancelStyle(button, style);
		}
		else
		{
			this.#setCancelStyle(button, style);
			this.#hasConsumerCancelStyle = this.#hasConsumerCancelStyle || button.getStyle() === style;
		}

		return button;
	}

	/**
	 * The cancel button is cached and shared between layouts, so each layout asks for its own style.
	 * The request goes through getCancelButton, which subclasses may override.
	 */
	#getLayoutCancelButton(style: AirButtonStyleValue): Button
	{
		this.#isLayoutCancelRequest = true;
		try
		{
			return this.getCancelButton({ style });
		}
		finally
		{
			this.#isLayoutCancelRequest = false;
		}
	}

	/**
	 * A layout keeps the style the consumer has chosen through getCancelButton or changed since a layout set it.
	 */
	#applyLayoutCancelStyle(button: Button, style: AirButtonStyleValue): void
	{
		const currentStyle = button.getStyle();
		if (this.#hasConsumerCancelStyle || (currentStyle && currentStyle !== this.#cancelLayoutStyle))
		{
			return;
		}

		this.#setCancelStyle(button, style);
		this.#cancelLayoutStyle = button.getStyle();
	}

	#setCancelStyle(button: Button, style: AirButtonStyleValue): void
	{
		// Styles exist only for air buttons; setStyle warns on the others.
		if (button.hasAirDesign() && button.getStyle() !== style)
		{
			button.setStyle(style);
		}
	}

	getYesButton(): Button
	{
		return this.cache.remember('yesBtn', () => {
			return new Button({
				id: MessageBoxButtons.YES,
				size: this.isMediumButtonSize() ? ButtonSize.MEDIUM : ButtonSize.SMALL,
				color: ButtonColor.PRIMARY,
				text: Loc.getMessage('UI_MESSAGE_BOX_YES_CAPTION'),
				events: {
					click: this.handleButtonClick
				},
				useAirDesign: this.useAirDesign,
				wide: this.useWideButtons,
			});
		});
	}

	getNoButton(): Button
	{
		return this.cache.remember('noBtn', () => {
			return new Button({
				id: MessageBoxButtons.NO,
				size: this.isMediumButtonSize() ? ButtonSize.MEDIUM : ButtonSize.SMALL,
				color: ButtonColor.LIGHT_BORDER,
				text: Loc.getMessage('UI_MESSAGE_BOX_NO_CAPTION'),
				events: {
					click: this.handleButtonClick
				},
				useAirDesign: this.useAirDesign,
				wide: this.useWideButtons,
				style: AirButtonStyle.OUTLINE,
			});
		});
	}

	getButtonsLayout(buttons: MessageBoxButtonsValue): Button[]
	{
		switch (buttons)
		{
			case MessageBoxButtons.OK:
				return [
					this.getOkButton()
				];
			case MessageBoxButtons.CANCEL:
				return [
					this.#getLayoutCancelButton(AirButtonStyle.OUTLINE),
				];
			case MessageBoxButtons.YES:
				return [
					this.getYesButton()
				];
			case MessageBoxButtons.NO:
				return [
					this.getNoButton()
				];
			case MessageBoxButtons.OK_CANCEL:
				return [
					this.getOkButton(),
					this.#getLayoutCancelButton(AirButtonStyle.OUTLINE),
				];
			case MessageBoxButtons.YES_NO:
				return [
					this.getYesButton(),
					this.getNoButton()
				];
			case MessageBoxButtons.YES_CANCEL:
				return [
					this.getYesButton(),
					this.#getLayoutCancelButton(AirButtonStyle.OUTLINE),
				];
			case MessageBoxButtons.YES_NO_CANCEL:
				return [
					this.getYesButton(),
					this.getNoButton(),
					this.#getLayoutCancelButton(AirButtonStyle.PLAIN),
				];
			default:
				return [];
		}
	}

	handleButtonClick(button: Button, event: Event): void
	{
		if (button.isDisabled())
		{
			return;
		}

		button.setDisabled(); // prevent a double click

		// Subclasses may register callbacks for custom button ids under the same naming scheme.
		const fn = Reflect.get(this, `${button.getId()}Callback`) as MessageBoxCallback | null | undefined;
		if (!fn)
		{
			button.setDisabled(false);
			this.close();
			return;
		}

		const result = fn(this, button, event);

		if (result === true)
		{
			button.setDisabled(false);
			this.close();
		}
		else if (result === false)
		{
			button.setDisabled(false);
		}
		else if (isThenable(result))
		{
			button.setWaiting();
			subscribe(
				result,
				() => {
					button.setWaiting(false);
					this.close();
				},
				() => {
					button.setWaiting(false);
				},
			);
		}
	}
}
