/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, sign_v2_api, ui_buttons, ui_system_dialog, ui_system_input, ui_system_typography, main_date) {
	'use strict';

	function createDialogButton(options) {
		return new ui_buttons.Button({
			useAirDesign: true,
			size: ui_buttons.ButtonSize.LARGE,
			collapsedIcon: '',
			text: options.text,
			style: options.style,
			dataset: {
				testid: options.testid
			},
			onclick: () => {
				options.onPress();
				return {};
			}
		});
	}

	const reasonMaxLength = 2000;
	class CancelDialog {
		#options;
		#dialog;
		#reason;
		#confirmButton;
		#content;
		#isSending = false;
		#isClosedByDecision = false;
		constructor(options) {
			this.#options = options;
			this.#reason = new ui_system_input.Input({
				label: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_LABEL') ?? '',
				ariaLabel: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_LABEL') ?? '',
				placeholder: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_PLACEHOLDER') ?? '',
				rowsQuantity: 3,
				resize: 'vertical',
				required: true,
				stretched: true,
				onInput: () => this.#onReasonInput()
			});
			this.#confirmButton = createDialogButton({
				text: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_CONFIRM') ?? '',
				style: ui_buttons.AirButtonStyle.FILLED_ALERT,
				testid: 'sign-b2e-processing-decision-cancel-confirm',
				onPress: () => {
					void this.#confirm();
				}
			});
			this.#confirmButton.setDisabled(true);
			const reasonLayout = this.#reason.render();
			main_core.Dom.attr(reasonLayout.querySelector('textarea'), 'maxlength', reasonMaxLength);
			this.#content = main_core.Tag.render`
			<div class="sign-b2e-processing-decision" data-testid="sign-b2e-processing-decision-cancel">
				${reasonLayout}
				${ui_system_typography.Text.render(main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_HINT') ?? '', {
			size: 'xs',
			tag: 'div',
			className: 'sign-b2e-processing-decision__hint'
		})}
			</div>
		`;
			this.#dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_TITLE') ?? '',
				content: this.#content,
				hasOverlay: true,
				leftButtons: [this.#confirmButton, createDialogButton({
					text: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_DISMISS') ?? '',
					style: ui_buttons.AirButtonStyle.PLAIN,
					testid: 'sign-b2e-processing-decision-cancel-dismiss',
					onPress: () => this.#dialog.hide()
				})]
			});
			this.#dialog.subscribe('onAfterShow', () => this.#onAfterShow());
			this.#dialog.subscribe('onHide', () => {
				if (!this.#isClosedByDecision) {
					this.#options.onDismiss();
				}
			});
		}
		show() {
			this.#dialog.show();
		}
		close() {
			this.#isClosedByDecision = true;
			this.#dialog.hide();
		}
		showReasonRequired() {
			this.#reason.setError(main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_REQUIRED') ?? '');
			this.#reason.focus();
		}
		#onAfterShow() {
			const dialogWindow = this.#content.closest('[role="dialog"]');
			if (dialogWindow) {
				main_core.Dom.attr(dialogWindow, 'aria-label', main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_TITLE') ?? '');
			}
			this.#reason.focus();
		}
		#onReasonInput() {
			if (this.#reason.getError() !== '') {
				this.#reason.setError('');
			}
			this.#confirmButton.setDisabled(this.#isSending || this.#getReason() === '');
		}
		async #confirm() {
			const reason = this.#getReason();
			if (this.#isSending || reason === '') {
				return;
			}
			this.#isSending = true;
			this.#confirmButton.setWaiting(true);
			try {
				await this.#options.onConfirm(reason);
			} finally {
				this.#isSending = false;
				this.#confirmButton.setWaiting(false);
				this.#confirmButton.setDisabled(this.#getReason() === '');
			}
		}
		#getReason() {
			return this.#reason.getValue().trim();
		}
	}

	function showDecisionMadeDialog(author) {
		return new Promise(resolve => {
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_MADE_TITLE') ?? '',
				content: main_core.Tag.render`<div>${renderAuthor(author)}</div>`,
				hasOverlay: true,
				leftButtons: [createDialogButton({
					text: main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_MADE_CLOSE') ?? '',
					style: ui_buttons.AirButtonStyle.FILLED,
					testid: 'sign-b2e-processing-decision-made-close',
					onPress: () => dialog.hide()
				})]
			});
			dialog.subscribe('onHide', () => resolve());
			dialog.show();
		});
	}
	function renderAuthor(author) {
		const name = author?.decidedByName;
		const decidedAt = author?.decidedAt;
		if (!main_core.Type.isStringFilled(name) || !main_core.Type.isNumber(decidedAt)) {
			return '';
		}
		const text = main_core.Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_MADE_TEXT', {
			'#NAME#': name,
			'#DATE#': main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), decidedAt),
			'#TIME#': main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT'), decidedAt)
		}) ?? '';
		return ui_system_typography.Text.render(text, {
			size: 'md',
			tag: 'div'
		});
	}

	const ProcessingDecisionResult = Object.freeze({
		done: 'done',
		alreadyMade: 'alreadyMade',
		notYet: 'notYet',
		dismissed: 'dismissed',
		failed: 'failed'
	});
	const noticeAutoHideDelay = 6000;
	class ProcessingDecision {
		#api = new sign_v2_api.Api();
		async approve(documentUid) {
			try {
				await this.#api.approveDocumentProcessing(documentUid);
				return ProcessingDecisionResult.done;
			} catch (error) {
				return this.#answerFailure(error);
			}
		}
		openCancelDialog(documentUid) {
			return new Promise(resolve => {
				const dialog = new CancelDialog({
					onConfirm: async reason => {
						try {
							await this.#api.cancelDocumentProcessing(documentUid, reason);
							dialog.close();
							resolve(ProcessingDecisionResult.done);
						} catch (error) {
							if (findError(error, sign_v2_api.DocumentProcessingErrorCode.reasonRequired)) {
								dialog.showReasonRequired();
								return;
							}
							if (findError(error, sign_v2_api.DocumentProcessingErrorCode.decisionAlreadyMade) || findError(error, sign_v2_api.DocumentProcessingErrorCode.decisionNotYet)) {
								dialog.close();
								resolve(await this.#answerFailure(error));
							}
						}
					},
					onDismiss: () => resolve(ProcessingDecisionResult.dismissed)
				});
				dialog.show();
			});
		}
		async #answerFailure(error) {
			const decisionNotYet = findError(error, sign_v2_api.DocumentProcessingErrorCode.decisionNotYet);
			if (decisionNotYet) {
				await showNotice(decisionNotYet.message ?? '');
				return ProcessingDecisionResult.notYet;
			}
			const decisionMade = findError(error, sign_v2_api.DocumentProcessingErrorCode.decisionAlreadyMade);
			if (!decisionMade) {
				return ProcessingDecisionResult.failed;
			}
			await showDecisionMadeDialog(decisionMade.customData ?? null);
			return ProcessingDecisionResult.alreadyMade;
		}
	}
	async function showNotice(message) {
		if (!main_core.Type.isStringFilled(message)) {
			return;
		}
		try {
			const {
				Center
			} = await main_core.Runtime.loadExtension('ui.notification');
			Center.notify({
				content: main_core.Text.encode(message),
				autoHideDelay: noticeAutoHideDelay
			});
		} catch (error) {
			console.error(error);
		}
	}
	function findError(error, code) {
		const errors = error?.errors ?? [];
		return errors.find(item => item?.code === code) ?? null;
	}

	exports.ProcessingDecision = ProcessingDecision;
	exports.ProcessingDecisionResult = ProcessingDecisionResult;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Sign.V2, BX.UI, BX.UI.System, BX.UI.System.Input, BX.UI.System.Typography, BX.Main);
//# sourceMappingURL=processing-decision.bundle.js.map
