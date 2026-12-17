/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, ui_dialogs_messagebox) {
	'use strict';

	class ConfirmModal {
		popup;
		callbacks;
		title;
		message;
		yesButtonText;
		noButtonText;
		targetContainer;
		constructor(config) {
			this.popup = null;
			this.callbacks = {
				onClickYesButton: main_core.Type.isFunction(config.onClickYesButton) ? config.onClickYesButton : () => {},
				onClickNoButton: main_core.Type.isFunction(config.onClickNoButton) ? config.onClickNoButton : () => {},
				onClose: main_core.Type.isFunction(config.onClose) ? config.onClose : () => {}
			};
			this.title = main_core.Type.isString(config.title) ? config.title : '';
			this.message = main_core.Type.isString(config.message) ? config.message : '';
			this.yesButtonText = main_core.Type.isString(config.yesButtonText) ? config.yesButtonText : '';
			this.noButtonText = main_core.Type.isString(config.noButtonText) ? config.noButtonText : '';
			this.targetContainer = main_core.Type.isDomNode(config.targetContainer) ? config.targetContainer : document.body;
		}
		#getButtons() {
			const buttons = [];
			if (this.yesButtonText) {
				const yesButton = this.#createButton('yes', this.yesButtonText, () => this.callbacks.onClickYesButton());
				main_core.Dom.attr(yesButton, 'data-testid', 'call-confirm-modal-yes-btn');
				buttons.push(yesButton);
			}
			if (this.noButtonText) {
				buttons.push(this.#createButton('no', this.noButtonText, () => this.callbacks.onClickNoButton()));
			}
			return buttons;
		}
		#createButton(kind, text, onClick) {
			return main_core.Dom.create('button', {
				props: {
					className: `call-confirm-modal__button call-confirm-modal__button-${kind}`
				},
				text,
				events: {
					click: () => {
						onClick();
						this.popup.close();
					}
				}
			});
		}
		create() {
			this.popup = ui_dialogs_messagebox.MessageBox.create({
				modal: true,
				popupOptions: {
					content: main_core.Dom.create('div', {
						props: {
							className: 'call-confirm-modal__content'
						},
						children: [main_core.Dom.create('div', {
							props: {
								className: 'call-confirm-modal__title'
							},
							text: this.title
						}), main_core.Dom.create('div', {
							props: {
								className: 'call-confirm-modal__message'
							},
							text: this.message
						}), main_core.Dom.create('div', {
							props: {
								className: 'call-confirm-modal__actions'
							},
							children: this.#getButtons()
						})]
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
						}
					}
				}
			});
		}
		show() {
			this.close();
			this.create();
			this.popup.show();
		}
		close() {
			if (this.popup) {
				this.popup.close();
			}
		}
	}

	exports.ConfirmModal = ConfirmModal;

})(this.BX.Call.ViewInternal = this.BX.Call.ViewInternal || {}, BX, BX.UI.Dialogs);
//# sourceMappingURL=confirm-modal.bundle.js.map
