/* eslint-disable */
type ConfirmModalCallbacks = {
	onClickYesButton: () => void;
	onClickNoButton: () => void;
	onClose: () => void;
};

type ConfirmModalOptions = {
	onClickYesButton?: () => void;
	onClickNoButton?: () => void;
	onClose?: () => void;
	title: string;
	message: string;
	yesButtonText: string;
	noButtonText: string;
	targetContainer?: HTMLElement;
};

declare namespace BX.Call.ViewInternal {
	class ConfirmModal {
		popup: BX.UI.Dialogs.MessageBox | null;
		callbacks: ConfirmModalCallbacks;
		title: string;
		message: string;
		yesButtonText: string;
		noButtonText: string;
		targetContainer: HTMLElement;
		constructor(config: ConfirmModalOptions);
		create(): void;
		show(): void;
		close(): void;
	}
}
