import {JNChatBaseClassInterface} from '../../../types/common';

declare class DialogBottomButtonsPanel {
	ui: JNChatBottomButtonsPanel;

	on<T extends keyof DialogBottomButtonsPanelEvents>(eventName: T, handler: DialogBottomButtonsPanelEvents[T]): void;
	off<T extends keyof DialogBottomButtonsPanelEvents>(eventName: T, handler: DialogBottomButtonsPanelEvents[T]): void;
	once<T extends keyof DialogBottomButtonsPanelEvents>(eventName: T, handler: DialogBottomButtonsPanelEvents[T]): void;

	show(params: BottomButtonsPanelShowParams): Promise<void>;
	hide(isAnimated?: boolean): Promise<void>;
	markHidden(): void;
}

export declare interface JNChatBottomButtonsPanel extends JNChatBaseClassInterface<DialogBottomButtonsPanelEvents>
{
	on<T extends keyof DialogBottomButtonsPanelEvents>(eventName: T, handler: DialogBottomButtonsPanelEvents[T]): void;
	off<T extends keyof DialogBottomButtonsPanelEvents>(eventName: T, handler: DialogBottomButtonsPanelEvents[T]): void;
	once<T extends keyof DialogBottomButtonsPanelEvents>(eventName: T, handler: DialogBottomButtonsPanelEvents[T]): void;

	// Rejects with { code: 'READ_ONLY' | 'DIALOG_UNAVAILABLE' } when the panel cannot be shown.
	show(params: BottomButtonsPanelShowParams): Promise<void>;
	hide(options?: { animated?: boolean }): Promise<void>;
}

declare type DialogBottomButtonsPanelEvents = {
	buttonTap: (id: string) => any,
	disabledButtonTap: (id: string) => any,
	hideDone: () => any,
}

declare type BottomButtonsPanelShowParams = {
	testId?: string,
	description?: {
		text: string,
		testId?: string,
	},
	buttons: Array<BottomButtonsPanelButton>,
}

declare type BottomButtonsPanelButton = {
	id: string,
	text: string,
	testId?: string,
	design?: 'filled' | 'filled-alert' | 'outline',
	height?: 'L',
	disabled?: boolean,
	hasLoader?: boolean,
}
