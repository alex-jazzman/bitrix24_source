/* eslint-disable */
declare global {
	namespace BX.UI.System.Alert {
		type AlertOptions = {
			design?: string;
			hasCloseButton?: boolean;
			leftImage?: string | null;
			content?: HTMLElement | string | null;
			events?: {
				closeButtonClick?: (() => void) | null;
			};
		};

		type AlertDesign = typeof AlertDesign[keyof typeof AlertDesign];

		class Alert {
			constructor(options?: AlertOptions);
			render(): HTMLElement;
			destroy(): void;
			get content(): HTMLElement | string | null;
			set content(content: HTMLElement | string | null);
			get design(): AlertDesign;
			set design(design: string);
			get leftImage(): string | null;
			set leftImage(image: string | null);
			get hasCloseButton(): boolean;
			set hasCloseButton(value: boolean);
			get onClose(): (() => void) | null;
			set onClose(callback: (() => void) | null);
			get container(): HTMLElement | null;
		}

		const AlertDesign: Readonly<{
			readonly tinted: 'tinted';
			readonly tintedSuccess: 'tinted-success';
			readonly tintedWarning: 'tinted-warning';
			readonly tintedAlert: 'tinted-alert';
		}>;
	}
}

export {};
