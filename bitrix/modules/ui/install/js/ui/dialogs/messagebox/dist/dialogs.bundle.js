/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_popup, ui_buttons) {
	'use strict';

	class MessageBoxButtons {
		static NONE = 'none';
		static OK = 'ok';
		static CANCEL = 'cancel';
		static YES = 'yes';
		static NO = 'no';
		static OK_CANCEL = 'ok_cancel';
		static YES_NO = 'yes_no';
		static YES_CANCEL = 'yes_cancel';
		static YES_NO_CANCEL = 'yes_no_cancel';
	}

	function hasTitleArgument(args) {
		if (!main_core.Type.isNil(args[0])) {
			return main_core.Type.isString(args[0]);
		}
		for (let index = 1; index < args.length; index++) {
			const arg = args[index];
			if (main_core.Type.isFunction(arg)) {
				return index % 2 === 1;
			}
			if (main_core.Type.isString(arg)) {
				return index % 2 === 0;
			}
			if (main_core.Type.isBoolean(arg)) {
				return index === 5;
			}
		}
		return true;
	}
	function isThenable(value) {
		return main_core.Type.isObject(value) && main_core.Type.isFunction(Reflect.get(value, 'then'));
	}
	function subscribe(thenable, onFulfilled, onRejected) {
		return thenable.then(onFulfilled, onRejected);
	}
	class MessageBox {
		popupWindow = null;
		title = null;
		message = null;
		modal = true;
		popupOptions = {};
		minWidth = 300;
		minHeight = 130;
		maxWidth = 400;
		buttons = [];
		mediumButtonSize = false;
		cacheable = false;
		useAirDesign = true;
		useWideButtons = true;
		cache;
		okCallback = null;
		cancelCallback = null;
		yesCallback = null;
		noCallback = null;
		#cancelLayoutStyle = null;
		#isAirDesignAsked = false;
		#hasConsumerCancelStyle = false;
		#isLayoutCancelRequest = false;
		constructor(options = {}) {
			options = main_core.Type.isPlainObject(options) ? options : {};
			this.popupOptions = main_core.Type.isPlainObject(options.popupOptions) ? {
				...options.popupOptions
			} : {};
			this.cache = new main_core.Cache.MemoryCache();
			this.handleButtonClick = this.handleButtonClick.bind(this);
			this.modal = options.modal !== false;
			this.cacheable = options.cacheable === true;
			this.setTitle(options.title);
			this.setMessage(options.message);
			this.setOkCallback(options.onOk);
			this.setCancelCallback(options.onCancel);
			this.setYesCallback(options.onYes);
			this.setNoCallback(options.onNo);
			this.useAirDesign = options.useAirDesign !== false;
			this.#isAirDesignAsked = options.useAirDesign === true;
			this.useWideButtons = this.useAirDesign;
			if (main_core.Type.isBoolean(options.mediumButtonSize)) {
				this.mediumButtonSize = options.mediumButtonSize;
			} else if (this.getTitle() !== null) {
				this.mediumButtonSize = true;
			}
			if (this.getTitle() !== null && main_core.Type.isUndefined(this.popupOptions.closeIcon)) {
				this.popupOptions.closeIcon = true;
			}
			if (this.isMediumButtonSize()) {
				this.minWidth = 400;
				this.minHeight = 200;
				this.maxWidth = 420;
			}
			this.minWidth = main_core.Type.isNumber(options.minWidth) ? options.minWidth : this.minWidth;
			this.minHeight = main_core.Type.isNumber(options.minHeight) ? options.minHeight : this.minHeight;
			this.maxWidth = main_core.Type.isNumber(options.maxWidth) ? options.maxWidth : this.maxWidth;
			this.setOkCaption(options.okCaption);
			this.setCancelCaption(options.cancelCaption);
			this.setYesCaption(options.yesCaption);
			this.setNoCaption(options.noCaption);
			this.setButtons(options.buttons);
		}
		static alert(message, ...args) {
			let title = null;
			let okCallback = null;
			let okCaption = null;
			if (args.length > 0) {
				if (hasTitleArgument(args)) {
					[title, okCallback, okCaption] = args;
				} else {
					[okCallback, okCaption] = args;
				}
			}
			const messageBox = this.create({
				message,
				title,
				popupOptions: {
					closeByEsc: true
				},
				okCaption,
				onOk: okCallback,
				buttons: MessageBoxButtons.OK
			});
			messageBox.show();
			return messageBox;
		}
		static confirm(message, ...args) {
			let title = null;
			let okCallback = null;
			let okCaption = null;
			let cancelCallback = null;
			let cancelCaption = null;
			let useAirDesign;
			if (args.length > 0) {
				if (hasTitleArgument(args)) {
					[title, okCallback, okCaption, cancelCallback, cancelCaption, useAirDesign] = args;
				} else {
					[okCallback, okCaption, cancelCallback, cancelCaption, useAirDesign] = args;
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
				buttons: MessageBoxButtons.OK_CANCEL
			});
			messageBox.show();
			return messageBox;
		}
		static show(options = {}) {
			const messageBox = this.create(options);
			messageBox.show();
			return messageBox;
		}
		static create(options = {}) {
			return new this(options);
		}
		show() {
			if (this.getPopupWindow().isDestroyed()) {
				this.popupWindow = null;
			}
			this.getPopupWindow().show();
		}
		close() {
			this.getPopupWindow().close();
		}
		getPopupWindow() {
			if (this.popupWindow === null) {
				const content = this.getMessage();
				const isAir = this.useAirDesign;
				const isContentText = main_core.Type.isString(content);
				const classBase = this.isMediumButtonSize() ? 'ui-message-box ui-message-box-medium-buttons' : 'ui-message-box';
				const classAir = isAir ? ' --air' : '';
				const classWithCloser = isAir && this.popupOptions.closeIcon === true ? ' --with-closer' : '';
				const hasContentPadding = isContentText || !this.#isAirDesignAsked;
				const classContentText = isAir && hasContentPadding ? ' --content-text' : '';
				const classSumm = classBase + classAir + classWithCloser + classContentText;
				this.popupWindow = new main_popup.Popup({
					bindElement: null,
					className: classSumm,
					content: content ?? undefined,
					titleBar: this.getTitle() ?? undefined,
					minWidth: this.minWidth,
					minHeight: this.minHeight,
					maxWidth: this.maxWidth,
					overlay: this.modal ? {
						opacity: 20
					} : undefined,
					cacheable: this.cacheable,
					closeIcon: false,
					contentBackground: 'transparent',
					padding: 0,
					buttons: this.getButtons(),
					...this.popupOptions
				});
			}
			return this.popupWindow;
		}
		setMessage(message) {
			if (main_core.Type.isString(message) || main_core.Type.isDomNode(message)) {
				this.message = message;
				if (this.popupWindow !== null) {
					this.popupWindow.setContent(message);
				}
			}
		}
		getMessage() {
			return this.message;
		}
		setTitle(title) {
			if (main_core.Type.isString(title)) {
				this.title = title;
				if (this.popupWindow !== null) {
					this.popupWindow.setTitleBar(title);
				}
			}
		}
		getTitle() {
			return this.title;
		}
		setButtons(buttons) {
			if (main_core.Type.isArray(buttons)) {
				this.buttons = buttons;
			} else if (main_core.Type.isString(buttons)) {
				this.buttons = this.getButtonsLayout(buttons);
			}
			if (this.popupWindow !== null) {
				this.popupWindow.setButtons(this.buttons);
			}
		}
		getButtons() {
			return this.buttons;
		}
		setOkCaption(caption) {
			if (main_core.Type.isString(caption)) {
				this.getOkButton().setText(caption);
			}
		}
		setCancelCaption(caption) {
			if (main_core.Type.isString(caption)) {
				this.getCancelButton().setText(caption);
			}
		}
		setYesCaption(caption) {
			if (main_core.Type.isString(caption)) {
				this.getYesButton().setText(caption);
			}
		}
		setNoCaption(caption) {
			if (main_core.Type.isString(caption)) {
				this.getNoButton().setText(caption);
			}
		}
		setOkCallback(fn) {
			if (main_core.Type.isFunction(fn)) {
				this.okCallback = fn;
			}
		}
		setCancelCallback(fn) {
			if (main_core.Type.isFunction(fn)) {
				this.cancelCallback = fn;
			}
		}
		setYesCallback(fn) {
			if (main_core.Type.isFunction(fn)) {
				this.yesCallback = fn;
			}
		}
		setNoCallback(fn) {
			if (main_core.Type.isFunction(fn)) {
				this.noCallback = fn;
			}
		}
		isMediumButtonSize() {
			return this.mediumButtonSize;
		}
		getOkButton() {
			return this.cache.remember('okBtn', () => {
				return new ui_buttons.Button({
					id: MessageBoxButtons.OK,
					size: this.isMediumButtonSize() ? ui_buttons.ButtonSize.MEDIUM : ui_buttons.ButtonSize.SMALL,
					color: ui_buttons.ButtonColor.PRIMARY,
					text: main_core.Loc.getMessage('UI_MESSAGE_BOX_OK_CAPTION'),
					events: {
						click: this.handleButtonClick
					},
					useAirDesign: this.useAirDesign,
					wide: this.useWideButtons
				});
			});
		}
		getCancelButton(options) {
			const button = this.cache.remember('cancelBtn', () => {
				this.#cancelLayoutStyle = ui_buttons.AirButtonStyle.OUTLINE;
				return new ui_buttons.CancelButton({
					id: MessageBoxButtons.CANCEL,
					size: this.isMediumButtonSize() ? ui_buttons.ButtonSize.MEDIUM : ui_buttons.ButtonSize.SMALL,
					text: main_core.Loc.getMessage('UI_MESSAGE_BOX_CANCEL_CAPTION'),
					events: {
						click: this.handleButtonClick
					},
					useAirDesign: this.useAirDesign,
					wide: this.useWideButtons,
					style: ui_buttons.AirButtonStyle.OUTLINE
				});
			});
			const style = options?.style;
			if (!style) {
				return button;
			}
			if (this.#isLayoutCancelRequest) {
				this.#applyLayoutCancelStyle(button, style);
			} else {
				this.#setCancelStyle(button, style);
				this.#hasConsumerCancelStyle = this.#hasConsumerCancelStyle || button.getStyle() === style;
			}
			return button;
		}
		#getLayoutCancelButton(style) {
			this.#isLayoutCancelRequest = true;
			try {
				return this.getCancelButton({
					style
				});
			} finally {
				this.#isLayoutCancelRequest = false;
			}
		}
		#applyLayoutCancelStyle(button, style) {
			const currentStyle = button.getStyle();
			if (this.#hasConsumerCancelStyle || currentStyle && currentStyle !== this.#cancelLayoutStyle) {
				return;
			}
			this.#setCancelStyle(button, style);
			this.#cancelLayoutStyle = button.getStyle();
		}
		#setCancelStyle(button, style) {
			if (button.hasAirDesign() && button.getStyle() !== style) {
				button.setStyle(style);
			}
		}
		getYesButton() {
			return this.cache.remember('yesBtn', () => {
				return new ui_buttons.Button({
					id: MessageBoxButtons.YES,
					size: this.isMediumButtonSize() ? ui_buttons.ButtonSize.MEDIUM : ui_buttons.ButtonSize.SMALL,
					color: ui_buttons.ButtonColor.PRIMARY,
					text: main_core.Loc.getMessage('UI_MESSAGE_BOX_YES_CAPTION'),
					events: {
						click: this.handleButtonClick
					},
					useAirDesign: this.useAirDesign,
					wide: this.useWideButtons
				});
			});
		}
		getNoButton() {
			return this.cache.remember('noBtn', () => {
				return new ui_buttons.Button({
					id: MessageBoxButtons.NO,
					size: this.isMediumButtonSize() ? ui_buttons.ButtonSize.MEDIUM : ui_buttons.ButtonSize.SMALL,
					color: ui_buttons.ButtonColor.LIGHT_BORDER,
					text: main_core.Loc.getMessage('UI_MESSAGE_BOX_NO_CAPTION'),
					events: {
						click: this.handleButtonClick
					},
					useAirDesign: this.useAirDesign,
					wide: this.useWideButtons,
					style: ui_buttons.AirButtonStyle.OUTLINE
				});
			});
		}
		getButtonsLayout(buttons) {
			switch (buttons) {
				case MessageBoxButtons.OK:
					return [this.getOkButton()];
				case MessageBoxButtons.CANCEL:
					return [this.#getLayoutCancelButton(ui_buttons.AirButtonStyle.OUTLINE)];
				case MessageBoxButtons.YES:
					return [this.getYesButton()];
				case MessageBoxButtons.NO:
					return [this.getNoButton()];
				case MessageBoxButtons.OK_CANCEL:
					return [this.getOkButton(), this.#getLayoutCancelButton(ui_buttons.AirButtonStyle.OUTLINE)];
				case MessageBoxButtons.YES_NO:
					return [this.getYesButton(), this.getNoButton()];
				case MessageBoxButtons.YES_CANCEL:
					return [this.getYesButton(), this.#getLayoutCancelButton(ui_buttons.AirButtonStyle.OUTLINE)];
				case MessageBoxButtons.YES_NO_CANCEL:
					return [this.getYesButton(), this.getNoButton(), this.#getLayoutCancelButton(ui_buttons.AirButtonStyle.PLAIN)];
				default:
					return [];
			}
		}
		handleButtonClick(button, event) {
			if (button.isDisabled()) {
				return;
			}
			button.setDisabled();
			const fn = Reflect.get(this, `${button.getId()}Callback`);
			if (!fn) {
				button.setDisabled(false);
				this.close();
				return;
			}
			const result = fn(this, button, event);
			if (result === true) {
				button.setDisabled(false);
				this.close();
			} else if (result === false) {
				button.setDisabled(false);
			} else if (isThenable(result)) {
				button.setWaiting();
				subscribe(result, () => {
					button.setWaiting(false);
					this.close();
				}, () => {
					button.setWaiting(false);
				});
			}
		}
	}

	exports.MessageBox = MessageBox;
	exports.MessageBoxButtons = MessageBoxButtons;

})(this.BX.UI.Dialogs = this.BX.UI.Dialogs || {}, BX, BX.Main, BX.UI);
//# sourceMappingURL=dialogs.bundle.js.map
