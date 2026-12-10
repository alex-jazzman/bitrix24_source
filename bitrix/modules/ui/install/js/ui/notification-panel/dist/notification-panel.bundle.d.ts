/* eslint-disable */
declare global {
	namespace BX.UI {
		type NotificationPanelOptions = {
			id?: string | null;
			styleClass?: string | null;
			content?: string | HTMLElement;
			textColor?: string | null;
			crossColor?: string | null;
			backgroundColor?: string | null;
			leftIcon?: BX.UI.IconSet.Icon | null;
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

		class NotificationPanel extends BX.Event.EventEmitter {
			options: NotificationPanelOptions;
			constructor(options: NotificationPanelOptions);
			getDefaultOptions(): NotificationPanelOptions;
			getContainer(): HTMLElement;
			getButtonsContainer(buttons: NonNullable<NotificationPanelOptions['rightButtons']>): HTMLElement;
			getContent(): HTMLElement;
			getFooter(): HTMLElement;
			getCloseButton(): HTMLElement;
			getPopup(): BX.Main.Popup;
			show(): void;
			hide(): void;
			hideByButton(): void;
		}
	}
}

export {};
