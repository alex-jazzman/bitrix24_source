/* eslint-disable */
declare namespace BX.Mail.Label.ViewButton {
	class ViewLabelButton {
		static init(): void;
		static refresh(button: HTMLElement): Promise<void>;
		static definitionChanged(): void;
	}
}
