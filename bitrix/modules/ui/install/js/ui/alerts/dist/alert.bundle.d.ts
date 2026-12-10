/* eslint-disable */
declare global {
	namespace BX.UI {
		type AlertOptions = {
			text?: string | number | null;
			color?: string | null;
			size?: string | null;
			icon?: string | null;
			customClass?: string | null;
			closeBtn?: boolean;
			animated?: boolean;
			beforeMessageHtml?: HTMLElement | null;
			afterMessageHtml?: HTMLElement | null;
		};

		class Alert {
			static Color: typeof AlertColor;
			static Size: typeof AlertSize;
			static Icon: typeof AlertIcon;
			constructor(options?: AlertOptions);
			setColor(color: string | null | undefined): void;
			getColor(): string | null | undefined;
			setSize(size: string | null | undefined): void;
			getSize(): string | null | undefined;
			setIcon(icon: string | null | undefined): void;
			getIcon(): string | null | undefined;
			setText(text: string | number | null | undefined): void;
			getText(): string;
			getTextContainer(): HTMLElement;
			setCloseBtn(closeBtn: boolean): void;
			getCloseBtn(): HTMLElement | null;
			setBeforeMessageHtml(element: HTMLElement): void;
			getBeforeMessageHtml(): HTMLElement | null | undefined;
			setAfterMessageHtml(element: HTMLElement): void;
			getAfterMessageHtml(): HTMLElement | null | undefined;
			setCustomClass(customClass: string | null | undefined): void;
			getCustomClass(): string | null | undefined;
			updateClassList(): void;
			animateOpening(): void;
			animateClosing(): void;
			show(): void;
			hide(): void;
			getContainer(): HTMLElement;
			render(): HTMLElement;
			renderTo(node: HTMLElement): HTMLElement | null;
			destroy(): void;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class AlertColor {
			static DEFAULT: string;
			static DANGER: string;
			static SUCCESS: string;
			static WARNING: string;
			static PRIMARY: string;
			static INFO: string;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class AlertSize {
			static MD: string;
			static XS: string;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class AlertIcon {
			static NONE: string;
			static INFO: string;
			static WARNING: string;
			static DANGER: string;
			static FORBIDDEN: string;
		}
	}
}

export {};
