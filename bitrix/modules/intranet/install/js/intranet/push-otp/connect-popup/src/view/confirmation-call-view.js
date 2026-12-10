import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { BaseCache, MemoryCache } from 'main.core.cache';
import 'main.qrcode';
import { AirButtonStyle, BaseButton, Button } from 'ui.buttons';
import 'ui.design-tokens';
import { PhoneFormatter } from 'ui.type';

import { buildCallLink, formatRemainingTime, getRemainingSecondsFromNow } from 'intranet.phone-confirmation';

import { Analytics } from '../analytics';
import { makeQrCodeTo } from '../util';
import { BaseView } from './base-view';

import './css/confirmation-call.css';

export const CallViewStatus = Object.freeze({
	Waiting: 'waiting',
	Expired: 'expired',
	Error: 'error',
	Renewing: 'renewing',
});

const QR_CODE_SIZE = 162;

/**
 * Shows a single call attempt: service number, its QR duplicate and the time the attempt is valid.
 * The view owns no network call - the attempt comes from outside and user actions leave as events.
 */
export class ConfirmationCallView extends BaseView
{
	#callAttempt: ?Object = null;
	#status: string = CallViewStatus.Waiting;
	#qrRenderer: function;
	#phoneNumberProvider: function;
	#container: BaseCache = new MemoryCache();
	#numberNode: HTMLElement;
	#attemptNode: HTMLElement;
	#qrNode: HTMLElement;
	#connectNode: HTMLElement;
	#timerNode: HTMLElement;
	#statusNode: HTMLElement;
	#errorNode: HTMLElement;
	#retryContainer: HTMLElement;
	#retryButton: HTMLButtonElement;
	#smsButton: ?Button;
	#backButton: BaseButton;
	#continueButton: Button;
	#timerInterval: ?number = null;
	#isShown: boolean = false;

	constructor(options: Object = {})
	{
		super(options);
		this.#qrRenderer = Type.isFunction(options.qrRenderer) ? options.qrRenderer : makeQrCodeTo;
		this.#phoneNumberProvider = Type.isFunction(options.phoneNumberProvider)
			? options.phoneNumberProvider
			: () => '';
		this.#numberNode = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-number" data-testid="bx-intranet-push-otp-connect-popup-call-number"></div>
		`;
		this.#attemptNode = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-attempt">
				<div class="intranet-push-otp-connect-popup__view-call-instruction">
					${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_INSTRUCTION')}
				</div>
				${this.#numberNode}
			</div>
		`;
		this.#qrNode = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-qr" role="img" data-testid="bx-intranet-push-otp-connect-popup-call-qr"></div>
		`;
		this.#timerNode = Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-call-timer"
				role="timer"
				data-testid="bx-intranet-push-otp-connect-popup-call-timer"
			></div>
		`;
		this.#statusNode = Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-call-status"
				role="status"
				aria-live="polite"
				data-testid="bx-intranet-push-otp-connect-popup-call-status"
			></div>
		`;
		this.#errorNode = Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-call-error"
				role="alert"
				data-testid="bx-intranet-push-otp-connect-popup-call-error"
			></div>
		`;
		this.#retryButton = this.#createRetryButton();
		this.#retryContainer = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-retry --hidden">${this.#retryButton}</div>
		`;
		this.#connectNode = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-connect-container --call">
				<div class="intranet-push-otp-connect-popup__view-call-info">
					${this.#attemptNode}
					${this.#timerNode}
					${this.#statusNode}
					${this.#errorNode}
					${this.#retryContainer}
				</div>
				${this.#qrNode}
			</div>
		`;
		this.#smsButton = options.canSwitchToSms === true ? this.#createSmsButton() : null;
		this.#backButton = this.#createBackButton();
		this.#continueButton = this.#createContinueButton();

		if (Type.isObjectLike(options.callAttempt))
		{
			this.setCallAttempt(options.callAttempt);
		}
	}

	render(): HTMLElement
	{
		return this.#container.remember('view', () => {
			return Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container" data-testid="bx-intranet-push-otp-connect-popup-call">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							<span>${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_TITLE')}</span>
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">
						${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_DESCRIPTION')}
					</div>
					${this.#connectNode}
					${this.#renderButtonContainer()}
				</div>
			`;
		});
	}

	setCallAttempt(callAttempt: Object): void
	{
		this.#callAttempt = callAttempt;
		this.#status = CallViewStatus.Waiting;
		this.#setRetryWaiting(false);
		this.#showNumber(callAttempt.providerPhoneNumber);
		this.#showQrCode(callAttempt.providerPhoneNumber);
		this.#applyStatus();
		this.#startTimer();
	}

	setError(message: ?string = null): void
	{
		this.#stopTimer();
		this.#status = CallViewStatus.Error;
		this.#setRetryWaiting(false);
		this.#errorNode.textContent = Type.isStringFilled(message)
			? message
			: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_ERROR');
		this.#applyStatus();
	}

	setExpired(): void
	{
		this.#stopTimer();
		this.#status = CallViewStatus.Expired;
		this.#setRetryWaiting(false);
		this.#applyStatus();
	}

	/**
	 * The expired attempt stays dimmed, while the new number the runtime asks for on its own is
	 * awaited on the busy retry instead of a verdict.
	 */
	setRenewing(): void
	{
		this.#stopTimer();
		this.#status = CallViewStatus.Renewing;
		this.#setRetryWaiting(true);
		this.#applyStatus();
	}

	setRetryWaiting(isWaiting: boolean): void
	{
		this.#setRetryWaiting(isWaiting === true);
	}

	getStatus(): string
	{
		return this.#status;
	}

	afterShow(option: Object): void
	{
		Analytics.sendEvent(Analytics.SHOW_CALL_CONFIRMATION);
		this.#isShown = true;
		if (this.#status === CallViewStatus.Waiting)
		{
			this.#startTimer();
		}
	}

	beforeDismiss(option: Object): void
	{
		this.#isShown = false;
		this.#stopTimer();
	}

	/**
	 * The switch to the sms belongs to the row only while the channel is reachable: without it the
	 * navigation is the single block of the row and keeps the alignment of every other view.
	 */
	#renderButtonContainer(): HTMLElement
	{
		const hasSmsButton = this.#smsButton !== null;
		const container = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-button-container">
				${hasSmsButton ? this.#smsButton.render() : ''}
				<div class="intranet-push-otp-connect-popup__view-call-navigation">
					${this.#backButton.render()}
					${this.#continueButton.render()}
				</div>
			</div>
		`;
		Dom.toggleClass(container, '--call', hasSmsButton);

		return container;
	}

	#showNumber(providerPhoneNumber: string): void
	{
		this.#numberNode.textContent = this.#formatPhoneNumber(providerPhoneNumber);
	}

	#formatPhoneNumber(providerPhoneNumber: string): string
	{
		try
		{
			const formattedPhoneNumber = PhoneFormatter.formatValue(providerPhoneNumber);

			return Type.isStringFilled(formattedPhoneNumber) ? formattedPhoneNumber : providerPhoneNumber;
		}
		catch
		{
			return providerPhoneNumber;
		}
	}

	#showQrCode(providerPhoneNumber: string): void
	{
		this.#qrNode.setAttribute(
			'aria-label',
			Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_QR_LABEL', {
				'#PHONE_NUMBER#': providerPhoneNumber,
			}),
		);
		this.#qrRenderer(this.#qrNode, buildCallLink(providerPhoneNumber), QR_CODE_SIZE);
		// The generator names its own image, so the labelled container stays the only accessible name.
		for (const node of this.#qrNode.children)
		{
			node.setAttribute('aria-hidden', 'true');
		}
	}

	#clearQrCode(): void
	{
		Dom.clean(this.#qrNode);
		this.#qrNode.removeAttribute('aria-label');
	}

	/**
	 * An ended attempt keeps its number and QR code in place, dimmed: the QR code dials a number that
	 * no longer works, so it leaves the accessibility tree while the status tells about the expiry.
	 */
	#applyStatus(): void
	{
		const isWaiting = this.#status === CallViewStatus.Waiting;
		const isError = this.#status === CallViewStatus.Error;
		const isAttemptInactive = !isWaiting && !isError;

		if (!isError)
		{
			this.#errorNode.textContent = '';
		}

		this.#statusNode.textContent = this.#status === CallViewStatus.Expired
			? Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_STATUS_EXPIRED')
			: '';

		if (!isWaiting)
		{
			this.#timerNode.textContent = '';
		}

		if (isError)
		{
			this.#clearQrCode();
		}

		if (isAttemptInactive)
		{
			this.#qrNode.setAttribute('aria-hidden', 'true');
		}
		else
		{
			this.#qrNode.removeAttribute('aria-hidden');
		}

		Dom.toggleClass(this.#attemptNode, '--hidden', isError);
		Dom.toggleClass(this.#attemptNode, '--inactive', isAttemptInactive);
		Dom.toggleClass(this.#qrNode, '--hidden', isError);
		Dom.toggleClass(this.#qrNode, '--inactive', isAttemptInactive);
		Dom.toggleClass(this.#connectNode, '--without-qr', isError);
		Dom.toggleClass(this.#statusNode, '--alert', this.#status === CallViewStatus.Expired);
		Dom.toggleClass(this.#retryContainer, '--hidden', isWaiting);
	}

	/**
	 * Only a shown view may own an interval: the popup dismisses the current view alone,
	 * so a countdown started on a hidden one would outlive the popup itself.
	 */
	#startTimer(): void
	{
		this.#stopTimer();
		this.#tickTimer();
		if (this.#isShown && this.#status === CallViewStatus.Waiting)
		{
			this.#timerInterval = setInterval(() => this.#tickTimer(), 1000);
		}
	}

	#stopTimer(): void
	{
		if (this.#timerInterval !== null)
		{
			clearInterval(this.#timerInterval);
			this.#timerInterval = null;
		}
	}

	#tickTimer(): void
	{
		if (this.#callAttempt === null)
		{
			return;
		}

		const remainingSeconds = getRemainingSecondsFromNow(this.#callAttempt.expiresAt);
		if (remainingSeconds <= 0)
		{
			this.#expire();

			return;
		}

		this.#timerNode.textContent = Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_TIMER', {
			'#TIME#': formatRemainingTime(remainingSeconds),
		});
	}

	#expire(): void
	{
		this.setExpired();
		this.emit('onCallExpired');
	}

	#createRetryButton(): HTMLButtonElement
	{
		const button = Tag.render`
			<button
				type="button"
				class="intranet-push-otp-connect-popup__view-enter-code-new intranet-push-otp-connect-popup__view-call-retry-link"
				data-testid="bx-intranet-push-otp-connect-popup-call-retry"
			>${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_RETRY_BTN')}</button>
		`;
		Event.bind(button, 'click', () => {
			if (button.disabled)
			{
				return;
			}

			this.emit('onRetryCall');
		});

		return button;
	}

	#setRetryWaiting(isWaiting: boolean): void
	{
		this.#retryButton.disabled = isWaiting;
		if (isWaiting)
		{
			this.#retryButton.setAttribute('aria-busy', 'true');
		}
		else
		{
			this.#retryButton.removeAttribute('aria-busy');
		}
	}

	#createSmsButton(): Button
	{
		return new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_SMS_BTN'),
			noCaps: true,
			size: Button.Size.MD,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			useAirDesign: true,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-call-sms',
			},
			onclick: () => {
				this.emit('onSwitchToSms');
				this.emit(
					'onNextView',
					{
						viewCode: 'code',
						options: { phoneNumber: this.#phoneNumberProvider() },
					},
				);
			},
		});
	}

	#createBackButton(): BaseButton
	{
		return new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_BUTTON_BACK'),
			noCaps: true,
			size: Button.Size.MD,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-call-back',
			},
			onclick: () => {
				this.emit('onPreviousView');
			},
		});
	}

	#createContinueButton(): Button
	{
		const button = new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_NEXT_BTN'),
			noCaps: true,
			size: Button.Size.MD,
			useAirDesign: true,
			props: {
				'aria-label': Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_CONTINUE_LABEL'),
				'data-testid': 'bx-intranet-push-otp-connect-popup-call-continue',
			},
		});
		button.setDisabled(true);

		return button;
	}
}
