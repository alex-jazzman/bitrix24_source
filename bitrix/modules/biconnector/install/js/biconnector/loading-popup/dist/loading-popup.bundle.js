/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_system_dialog, ui_system_typography, biconnector_errorMessage, ui_notification, biconnector_dialogA11y) {
	'use strict';

	class LoadingPopup {
		#isPopupClosedByUser = false;
		#loadingPopup = null;
		#dialogA11y = null;
		#contentNode = null;
		#opener;
		#loadingMessage;
		#errorMessage;
		#popupOptions;
		#callbacks;
		constructor(options = {}) {
			this.#loadingMessage = options.loadingMessage || main_core.Loc.getMessage('BICONNECTOR_LOADING_POPUP_LOAD_MESSAGE');
			this.#errorMessage = options.errorMessage || main_core.Loc.getMessage('BICONNECTOR_LOADING_POPUP_LOAD_ERROR');
			this.#opener = options.opener;
			const defaultOptions = this.#getDefaultPopupOptions();
			this.#popupOptions = {
				...defaultOptions,
				...options.popupOptions
			};
			this.#callbacks = options.callbacks;
		}
		showLoadPopup() {
			this.#isPopupClosedByUser = false;
			this.#loadingPopup = new ui_system_dialog.Dialog(this.#popupOptions);
			this.#bindA11y(this.#loadingPopup);
			this.#loadingPopup.show();
			this.#callbacks.loadData().then(result => {
				if (this.#isPopupClosedByUser) {
					return;
				}

				// The waiting is closed for the next window, so the focus goes there, not back to the opener.
				const opener = this.#dialogA11y?.getOpener() ?? null;
				this.#dialogA11y?.skipRestore();
				this.#hideLoadingPopup();
				if (this.#callbacks.checkData(result)) {
					this.#callbacks.onSuccess({
						opener
					});
				} else {
					this.#callbacks.onFail({
						opener
					});
				}
			}).catch(response => {
				this.#hideLoadingPopup();
				ui_notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, this.#errorMessage)
				});
			});
		}
		#bindA11y(dialog) {
			this.#dialogA11y = null;
			const content = this.#popupOptions.content;
			const contentNode = main_core.Type.isElementNode(content) ? content : this.#contentNode;
			if (!main_core.Type.isElementNode(contentNode)) {
				return;
			}
			const options = {
				label: this.#loadingMessage,
				announce: this.#loadingMessage,
				narrow: true
			};
			if (this.#opener !== undefined) {
				options.opener = this.#opener;
			}
			this.#dialogA11y = biconnector_dialogA11y.DialogA11y.bind(dialog, contentNode, options);
		}
		#hideLoadingPopup() {
			if (this.#loadingPopup) {
				this.#loadingPopup.hide();
				this.#loadingPopup = null;
			}
		}
		#getDefaultPopupOptions() {
			return {
				content: this.#getContent(),
				width: 400,
				height: 176,
				title: ' ',
				hasCloseButton: true,
				hasOverlay: true,
				disableScrolling: false,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				events: {
					onHide: () => {
						this.#isPopupClosedByUser = true;
					}
				}
			};
		}
		#getContent() {
			const loadingText = ui_system_typography.Text.render(this.#loadingMessage, {
				size: 'sm'
			});
			this.#contentNode = main_core.Tag.render`
			<div class="biconnector-loading-popup">
				<div class="biconnector-loading-popup-spinner-wrapper">
					<img
						class="biconnector-loading-popup-spinner"
						src="/bitrix/js/biconnector/loading-popup/src/images/spinner.webp"
						alt=""
					/>
				</div>
				<div class="biconnector-loading-popup-text">
					${loadingText}
				</div>
			</div>
		`;
			return this.#contentNode;
		}
	}

	exports.LoadingPopup = LoadingPopup;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI.System, BX.UI.System.Typography, BX.BIConnector, BX.UI.Notification, BX.BIConnector);
