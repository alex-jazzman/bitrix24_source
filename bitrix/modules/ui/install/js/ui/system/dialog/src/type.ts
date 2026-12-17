import { type BaseEvent } from 'main.core.events';
import { DialogAnglePositions } from './const';

export type DialogAnglePositon = typeof DialogAnglePositions[keyof typeof DialogAnglePositions];

export type DialogStickPosition = 'top' | 'left' | 'bottom' | 'right';

export type DialogCloseConfirmation = {
	title?: string;
	message?: string;
	confirmCaption?: string;
	cancelCaption?: string;
	// Checked on each close attempt: false closes the dialog without asking.
	shouldConfirm?: () => boolean;
};

export type DialogEventHandler = (event: BaseEvent) => void;
export type DialogEvents = {
	onHide?: DialogEventHandler;
	onAfterHide?: DialogEventHandler;
	onShow?: DialogEventHandler;
	onAfterShow?: DialogEventHandler;
};

export type DialogButton = {
	render(): HTMLElement;
};
