/* eslint-disable */
declare global {
	namespace BX.UI.Dialogs {
		type MessageBoxMessage = string | Element | Node;

		/**
		 * Returning true closes the box, false keeps it open and enables the button again,
		 * a Promise, BX.Promise or another thenable keeps the button waiting until it settles and closes the box on success.
		 * Any other result leaves the box open with the button disabled.
		 */
		type MessageBoxCallback<T extends MessageBox = MessageBox> = (messageBox: T, button: BX.UI.Button, event: globalThis.Event) => unknown;

		type MessageBoxOptions = {
			message?: MessageBoxMessage | null;
			title?: string | null;
			popupOptions?: BX.Main.PopupOptions;
			modal?: boolean;
			cacheable?: boolean;
			minWidth?: number;
			minHeight?: number;
			maxWidth?: number;
			onOk?: MessageBoxCallback | null;
			onCancel?: MessageBoxCallback | null;
			onYes?: MessageBoxCallback | null;
			onNo?: MessageBoxCallback | null;
			okCaption?: string | null;
			cancelCaption?: string | null;
			yesCaption?: string | null;
			noCaption?: string | null;
			mediumButtonSize?: boolean;
			/** The air design of the box and its buttons; on by default. */
			useAirDesign?: boolean;
			buttons?: MessageBoxButtonsValue | BX.UI.Button[];
		};

		type MessageBoxButtonsValue = (typeof MessageBoxButtons)[Exclude<keyof typeof MessageBoxButtons, 'prototype'>];

		/**
		 * @namespace {BX.UI.Dialogs}
		 */
		class MessageBox {
			popupWindow: BX.Main.Popup | null;
			title: string | null;
			message: MessageBoxMessage | null;
			modal: boolean;
			popupOptions: BX.Main.PopupOptions;
			minWidth: number;
			minHeight: number;
			maxWidth: number;
			buttons: BX.UI.Button[];
			mediumButtonSize: boolean;
			cacheable: boolean;
			useAirDesign: boolean;
			useWideButtons: boolean;
			cache: InstanceType<typeof BX.Cache.MemoryCache>;
			okCallback: MessageBoxCallback | null;
			cancelCallback: MessageBoxCallback | null;
			yesCallback: MessageBoxCallback | null;
			noCallback: MessageBoxCallback | null;
			constructor(options?: MessageBoxOptions);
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
			static alert<T extends MessageBox>(this: MessageBoxFactory<T>, message: MessageBoxMessage, okCallback?: MessageBoxCallback<T> | null, okCaption?: string | null): T;
			static alert<T extends MessageBox>(this: MessageBoxFactory<T>, message: MessageBoxMessage, title: string | null | undefined, okCallback?: MessageBoxCallback<T> | null, okCaption?: string | null): T;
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
			static confirm<T extends MessageBox>(this: MessageBoxFactory<T>, message: MessageBoxMessage, okCallback?: MessageBoxCallback<T> | null, okCaption?: string | null, cancelCallback?: MessageBoxCallback<T> | null, cancelCaption?: string | null, useAirDesign?: boolean): T;
			static confirm<T extends MessageBox>(this: MessageBoxFactory<T>, message: MessageBoxMessage, title: string | null | undefined, okCallback?: MessageBoxCallback<T> | null, okCaption?: string | null, cancelCallback?: MessageBoxCallback<T> | null, cancelCaption?: string | null, useAirDesign?: boolean): T;
			static show<T extends MessageBox>(this: MessageBoxFactory<T>, options?: MessageBoxOptions): T;
			static create<T extends MessageBox>(this: new (options?: MessageBoxOptions) => T, options?: MessageBoxOptions): T;
			show(): void;
			close(): void;
			getPopupWindow(): BX.Main.Popup;
			setMessage(message?: MessageBoxMessage | null): void;
			getMessage(): MessageBoxMessage | null;
			setTitle(title?: string | null): void;
			getTitle(): string | null;
			setButtons(buttons?: MessageBoxButtonsValue | BX.UI.Button[] | null): void;
			getButtons(): BX.UI.Button[];
			setOkCaption(caption?: string | null): void;
			setCancelCaption(caption?: string | null): void;
			setYesCaption(caption?: string | null): void;
			setNoCaption(caption?: string | null): void;
			setOkCallback(fn?: MessageBoxCallback | null): void;
			setCancelCallback(fn?: MessageBoxCallback | null): void;
			setYesCallback(fn?: MessageBoxCallback | null): void;
			setNoCallback(fn?: MessageBoxCallback | null): void;
			isMediumButtonSize(): boolean;
			getOkButton(): BX.UI.Button;
			getCancelButton(options?: {
				style?: BX.UI.AirButtonStyleValue;
			}): BX.UI.Button;
			getYesButton(): BX.UI.Button;
			getNoButton(): BX.UI.Button;
			getButtonsLayout(buttons: MessageBoxButtonsValue): BX.UI.Button[];
			handleButtonClick(button: BX.UI.Button, event: globalThis.Event): void;
		}

		/**
		 * @namespace BX.UI.Dialogs
		 */
		class MessageBoxButtons {
			static NONE: 'none';
			static OK: 'ok';
			static CANCEL: 'cancel';
			static YES: 'yes';
			static NO: 'no';
			static OK_CANCEL: 'ok_cancel';
			static YES_NO: 'yes_no';
			static YES_CANCEL: 'yes_cancel';
			static YES_NO_CANCEL: 'yes_no_cancel';
		}
	}
}

/** The class a static factory is called on: MessageBox itself or a subclass. */
type MessageBoxFactory<T extends BX.UI.Dialogs.MessageBox> = {
	new (options?: BX.UI.Dialogs.MessageBoxOptions): T;
	create<U extends BX.UI.Dialogs.MessageBox>(this: new (options?: BX.UI.Dialogs.MessageBoxOptions) => U, options?: BX.UI.Dialogs.MessageBoxOptions): U;
};

export {};
