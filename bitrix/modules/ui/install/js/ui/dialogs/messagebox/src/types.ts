import { type PopupOptions } from 'main.popup';
import { type Button } from 'ui.buttons';

import { type MessageBoxButtonsValue } from './messageboxbuttons';
import { type default as MessageBox } from './messagebox';

export type MessageBoxMessage = string | Element | Node;

/**
 * Returning true closes the box, false keeps it open and enables the button again,
 * a Promise, BX.Promise or another thenable keeps the button waiting until it settles and closes the box on success.
 * Any other result leaves the box open with the button disabled.
 */
export type MessageBoxCallback<T extends MessageBox = MessageBox> = (
	messageBox: T,
	button: Button,
	event: Event,
) => unknown;

export type MessageBoxOptions = {
	message?: MessageBoxMessage | null;
	title?: string | null;
	popupOptions?: PopupOptions;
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
	buttons?: MessageBoxButtonsValue | Button[];
};
