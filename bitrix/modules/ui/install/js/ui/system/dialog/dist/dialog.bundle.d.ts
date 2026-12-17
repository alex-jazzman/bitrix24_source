/* eslint-disable */
declare global {
	namespace BX.UI.System {
		type DialogOptions = {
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
		};

		type DialogButton = {
			render(): HTMLElement;
		};

		type DialogEvents = {
			onHide?: DialogEventHandler;
			onAfterHide?: DialogEventHandler;
			onShow?: DialogEventHandler;
			onAfterShow?: DialogEventHandler;
		};

		type DialogCloseConfirmation = {
			title?: string;
			message?: string;
			confirmCaption?: string;
			cancelCaption?: string;
			shouldConfirm?: () => boolean;
		};

		const DialogBackground: Readonly<{
			default: "default";
			vibrant: "vibrant";
		}>;

		class Dialog extends Event.EventEmitter {
			constructor(options?: DialogOptions);
			static show(options?: DialogOptions): void;
			subscribeFromOptions(events: {
				[eventName: string]: Function;
			}): void;
			show(): void;
			hide(): void;
			setCloseConfirmation(confirmation: DialogCloseConfirmation | null): void;
			requestClose(): void;
			setTitle(title: string): void;
			setSubtitle(subtitle: string): void;
			setContent(content: HTMLElement): void;
			setLeftButtons(buttons: DialogButton[]): void;
			setCenterButtons(buttons: DialogButton[]): void;
			setRightButtons(buttons: DialogButton[]): void;
		}
	}
}

type DialogEventHandler = (event: BX.Event.BaseEvent) => void;

type DialogBackgroundType = typeof BX.UI.System.DialogBackground[keyof typeof BX.UI.System.DialogBackground];

export {};
