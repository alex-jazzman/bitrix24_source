import {JNChatBaseClassInterface} from '../../../types/common';

declare class DialogTextField {
	ui: JNChatTextField;

	on<T extends keyof DialogTextFieldEvents>(eventType: T, handler: DialogTextFieldEvents[T]): void;
	off<T extends keyof DialogTextFieldEvents>(eventType: T, handler: DialogTextFieldEvents[T]): void;
	once<T extends keyof DialogTextFieldEvents>(eventType: T, handler: DialogTextFieldEvents[T]): void;

	setSendButton(model: SendButtonModel): void;
	setSendButtonState(stateId: SendButtonStateId): void;
	setSendButtonToForcedState(flag: boolean): void;
	showActionButtonPopupMenu(items: Array<TextFieldMenuItem>, sections: Array<TextFieldMenuSection>): void;
}

declare interface JNChatTextField extends JNChatBaseClassInterface<DialogTextFieldEvents>
{
	on<T extends keyof DialogTextFieldEvents>(eventType: T, handler: DialogTextFieldEvents[T]): void;
	off<T extends keyof DialogTextFieldEvents>(eventType: T, handler: DialogTextFieldEvents[T]): void;
	once<T extends keyof DialogTextFieldEvents>(eventType: T, handler: DialogTextFieldEvents[T]): void;

	getText(): string;
	setText(text: string): void;
	replaceText(fromIndex: number, toIndex: number, text: string): void;
	getCursorIndex(): number;
	setPlaceholder(text: string): void;
	show(params: { animated: boolean }): void;
	showActionButton(params: { id: string, icon: { name: string, tintColor: string } }): void;
	showActionButtonPopupMenu(items: Array<TextFieldMenuItem>, sections: Array<TextFieldMenuSection>): void;
	hideActionButton(): void;
	hide(params: { animated: boolean }): void;
	setQuote(message: object, params: QuoteParams): void;
	removeQuote(): void;
	hideKeyboard(): void;
	showKeyboard(): void;
	enableAlwaysSendButtonMode(allow: boolean): void;
	setSendButtonColors(colors: { enabled: string, disabled: string }): void;
	clear(): void;
	showAssistantButtons(buttons: AssistantButton[], animated: boolean): Promise<any>;
	hideAssistantButtons(animated: boolean): Promise<any>;
	updateAssistantButton(id: AssistantButton['id'], button:AssistantButton, animated?: boolean): Promise<any>;
	removeAssistantButton(id: AssistantButton['id']): Promise<any>;
	setTextActions(actions: TextAction[]): void;
	setSelectionRange(startIndex: number, endIndex: number): void;
	setSendButton(model: SendButtonModel): void;
	setSendButtonState(stateId: SendButtonStateId): void;
	setSendButtonToForcedState(flag: boolean): void;
}

declare type SendButtonStateId = 'disabled' | 'filled' | 'edit' | 'stop';

/** One item of the popup menu of the input bar; `iconName` is an asset of the native side. */
declare type TextFieldMenuItem = {
	id: string,
	title: string,
	sectionCode: string,
	iconName?: string,
};

declare type TextFieldMenuSection = {
	id: string,
	title: string,
};

declare type SendButtonModel = {
	id: SendButtonStateId,
	iconName: string,
	height: string,
	design: string,
	testId?: string,
	disabled?: boolean,
};

declare type DialogTextFieldEvents = {
	changeState: (text: string, inputCharacters: string, cursorPosition: number) => any,
	changeText: (text: string) => any,
	quoteTap: (message: object) => any,
	quoteRemoveAnimationEnd: () => any,
	cancelQuote: () => any,
	blur: () => any,
	focus: () => any,
	textActionTap: (event: TextActionTapEvent) => any,
}

export interface TextAction {
	id: string;
	title: string;
	items?: TextActionItem[];
}

export interface TextActionItem {
	id: string;
	title: string;
}

export interface TextActionTapEvent {
	text: string;
	actionId: string;
	startIndex: number;
	endIndex: number;
}

export interface AssistantButton {
	id: string
	text: string,
	testId: string,
	iconName: string,
	imageUrl: string,
	size: 'M' | 'S',
	design: 'primary' | 'success' | 'alert' | 'black' | 'grey' | 'disabled-alike',
	mode: 'solid' | 'outline',
	rounded: boolean,
	dropdown: boolean,
}

declare type QuoteParams = {
	type: string,
	openKeyboard: boolean,
	title?: string | null,  // (56+ API)
	text?: string | null,  // (56+ API)
	icon?: { // (58+ API)
		name: string,
		tintColor: string,
	},
}
