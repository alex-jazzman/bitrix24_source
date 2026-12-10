import { Dom, Loc, Tag } from 'main.core';
import { AirButtonStyle, type Button } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Input } from 'ui.system.input';
import { Text } from 'ui.system.typography';

import { createDialogButton } from './dialog-button';

import './style.css';

type CancelDialogOptions = {
	onConfirm: (reason: string) => Promise<void>,
	onDismiss: () => void,
};

// the server refuses a longer reason
const reasonMaxLength = 2000;

/**
 * The reason is the only word of the company the employee gets, so the dialog
 * does not let the cancellation go without one.
 */
export class CancelDialog
{
	#options: CancelDialogOptions;
	#dialog: Dialog;
	#reason: Input;
	#confirmButton: Button;
	#content: HTMLElement;
	#isSending: boolean = false;
	#isClosedByDecision: boolean = false;

	constructor(options: CancelDialogOptions)
	{
		this.#options = options;
		this.#reason = new Input({
			label: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_LABEL') ?? '',
			ariaLabel: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_LABEL') ?? '',
			placeholder: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_PLACEHOLDER') ?? '',
			rowsQuantity: 3,
			resize: 'vertical',
			required: true,
			stretched: true,
			onInput: () => this.#onReasonInput(),
		});
		this.#confirmButton = createDialogButton({
			text: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_CONFIRM') ?? '',
			style: AirButtonStyle.FILLED_ALERT,
			testid: 'sign-b2e-processing-decision-cancel-confirm',
			onPress: () => {
				void this.#confirm();
			},
		});
		this.#confirmButton.setDisabled(true);
		const reasonLayout = this.#reason.render();
		Dom.attr(reasonLayout.querySelector('textarea'), 'maxlength', reasonMaxLength);
		this.#content = Tag.render`
			<div class="sign-b2e-processing-decision" data-testid="sign-b2e-processing-decision-cancel">
				${reasonLayout}
				${Text.render(Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_HINT') ?? '', {
					size: 'xs',
					tag: 'div',
					className: 'sign-b2e-processing-decision__hint',
				})}
			</div>
		`;
		this.#dialog = new Dialog({
			title: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_TITLE') ?? '',
			content: this.#content,
			hasOverlay: true,
			leftButtons: [
				this.#confirmButton,
				createDialogButton({
					text: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_DISMISS') ?? '',
					style: AirButtonStyle.PLAIN,
					testid: 'sign-b2e-processing-decision-cancel-dismiss',
					onPress: () => this.#dialog.hide(),
				}),
			],
		});
		this.#dialog.subscribe('onAfterShow', () => this.#onAfterShow());
		this.#dialog.subscribe('onHide', () => {
			if (!this.#isClosedByDecision)
			{
				this.#options.onDismiss();
			}
		});
	}

	show(): void
	{
		this.#dialog.show();
	}

	close(): void
	{
		this.#isClosedByDecision = true;
		this.#dialog.hide();
	}

	showReasonRequired(): void
	{
		this.#reason.setError(Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_REASON_REQUIRED') ?? '');
		this.#reason.focus();
	}

	#onAfterShow(): void
	{
		const dialogWindow = this.#content.closest<HTMLElement>('[role="dialog"]');
		if (dialogWindow)
		{
			Dom.attr(dialogWindow, 'aria-label', Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_CANCEL_TITLE') ?? '');
		}

		this.#reason.focus();
	}

	#onReasonInput(): void
	{
		if (this.#reason.getError() !== '')
		{
			this.#reason.setError('');
		}

		this.#confirmButton.setDisabled(this.#isSending || this.#getReason() === '');
	}

	async #confirm(): Promise<void>
	{
		const reason = this.#getReason();
		if (this.#isSending || reason === '')
		{
			return;
		}

		this.#isSending = true;
		this.#confirmButton.setWaiting(true);
		try
		{
			await this.#options.onConfirm(reason);
		}
		finally
		{
			this.#isSending = false;
			this.#confirmButton.setWaiting(false);
			this.#confirmButton.setDisabled(this.#getReason() === '');
		}
	}

	#getReason(): string
	{
		return this.#reason.getValue().trim();
	}
}
