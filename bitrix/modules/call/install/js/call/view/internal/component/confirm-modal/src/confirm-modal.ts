import { Dom, Type } from 'main.core';
import { MessageBox } from 'ui.dialogs.messagebox';

import './confirm-modal.css';

type ConfirmModalOptions = {
	onClickYesButton?: () => void;
	onClickNoButton?: () => void;
	onClose?: () => void;
	title: string;
	message: string;
	// a button whose text is empty is not shown
	yesButtonText: string;
	noButtonText: string;
	// document.body when omitted
	targetContainer?: HTMLElement;
};

type ConfirmModalCallbacks = {
	onClickYesButton: () => void;
	onClickNoButton: () => void;
	onClose: () => void;
};

type ConfirmModalButtonKind = 'yes' | 'no';

export class ConfirmModal
{
	popup: MessageBox | null;
	callbacks: ConfirmModalCallbacks;
	title: string;
	message: string;
	yesButtonText: string;
	noButtonText: string;
	targetContainer: HTMLElement;

	constructor(config: ConfirmModalOptions)
	{
		this.popup = null;

		this.callbacks = {
			onClickYesButton: Type.isFunction(config.onClickYesButton) ? config.onClickYesButton : () => {},
			onClickNoButton: Type.isFunction(config.onClickNoButton) ? config.onClickNoButton : () => {},
			onClose: Type.isFunction(config.onClose) ? config.onClose : () => {},
		};

		this.title = Type.isString(config.title) ? config.title : '';
		this.message = Type.isString(config.message) ? config.message : '';
		this.yesButtonText = Type.isString(config.yesButtonText) ? config.yesButtonText : '';
		this.noButtonText = Type.isString(config.noButtonText) ? config.noButtonText : '';
		this.targetContainer = Type.isDomNode(config.targetContainer) ? config.targetContainer : document.body;
	}

	#getButtons(): HTMLElement[]
	{
		const buttons: HTMLElement[] = [];

		if (this.yesButtonText)
		{
			const yesButton = this.#createButton('yes', this.yesButtonText, () => this.callbacks.onClickYesButton());
			Dom.attr(yesButton, 'data-testid', 'call-confirm-modal-yes-btn');
			buttons.push(yesButton);
		}

		if (this.noButtonText)
		{
			buttons.push(this.#createButton('no', this.noButtonText, () => this.callbacks.onClickNoButton()));
		}

		return buttons;
	}

	#createButton(kind: ConfirmModalButtonKind, text: string, onClick: () => void): HTMLElement
	{
		return Dom.create('button', {
			props: { className: `call-confirm-modal__button call-confirm-modal__button-${kind}` },
			text,
			events: {
				click: () => {
					onClick();
					this.popup!.close();
				},
			},
		});
	}

	create(): void
	{
		this.popup = MessageBox.create({
			modal: true,
			popupOptions: {
				content: Dom.create('div', {
					props: { className: 'call-confirm-modal__content' },
					children: [
						Dom.create('div', {
							props: { className: 'call-confirm-modal__title' },
							text: this.title,
						}),
						Dom.create('div', {
							props: { className: 'call-confirm-modal__message' },
							text: this.message,
						}),
						Dom.create('div', {
							props: { className: 'call-confirm-modal__actions' },
							children: this.#getButtons(),
						}),
					],
				}),
				className: 'call-confirm-modal',
				darkMode: true,
				contentBackground: '#22272B',
				contentBorderRadius: '10px',
				autoHide: false,
				closeByEsc: false,
				closeIcon: true,
				contentNoPaddings: true,
				width: 420,
				maxWidth: 420,
				animation: 'fading',
				targetContainer: this.targetContainer,
				events: {
					onPopupClose: () => {
						this.callbacks.onClose();
						this.popup = null;
					},
				},
			},
		});
	}

	show(): void
	{
		this.close();
		this.create();

		this.popup!.show();
	}

	close(): void
	{
		if (this.popup)
		{
			this.popup.close();
		}
	}
}
