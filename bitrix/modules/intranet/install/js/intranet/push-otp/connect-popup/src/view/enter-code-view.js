import { Browser, Dom, Loc, Tag, Type } from 'main.core';
import { type BaseCache, MemoryCache } from 'main.core.cache';
import { AirButtonStyle, type BaseButton, Button } from 'ui.buttons';

import { getRemainingSecondsFromNow, resolveResendAt } from 'intranet.phone-confirmation';

import { Analytics } from '../analytics';
import { getOtpErrorMessage, isOtpConnectionSuccessful } from '../otp-error.ts';
import { CodeInput } from '../code-input';
import { sendConfirmationCodeRequest } from '../request';
import { BaseView, MOBILE_POPUP_WIDTH } from './base-view';
import { SendNumberView } from './send-number-view';
import { createFinishButton, createSwitchChannelButton, createSwitchToCallButton } from './switch-channel-button';

import './css/enter-code.css';

const resolveCallback = (candidate: ?Function, fallback: Function): Function => {
	return Type.isFunction(candidate) ? candidate : fallback;
};

export class EnterCodeView extends BaseView
{
	#signedUserId: ?string;
	#cooldown: number = 0;
	#input: CodeInput;
	#button: Button;
	#errorContainer: HTMLElement;
	#timerContainer: HTMLElement;
	#cooldownInterval: number;
	#isPhoneNumberConfirmed: boolean = false;
	#codeSent: boolean = false;
	#container: BaseCache = new MemoryCache();
	#phoneNumber: string = '';
	#backButton: BaseButton;
	#isFirstView: boolean = false;
	#skipButton: Button;
	#forceChangeMode: boolean = false;
	#isMobile: boolean;
	#confirmationState: ?Object = null;
	#sendCodeRequest: function;
	#onContactConfirmed: (flowId: ?string) => Promise;
	#isSkippingDeviceConnectProvider: () => boolean;
	#flowIdProvider: () => ?string;
	#isContactConfirmed: boolean = false;
	#canSwitchChannelProvider: () => boolean;
	#switchChannelButton: Button;
	#canFinishProvider: () => boolean;
	#finishButton: Button;
	#previousViewCode: ?string = null;
	#canSwitchToCallProvider: () => boolean;
	#switchToCallButton: Button;

	constructor(options)
	{
		super(options);
		this.#signedUserId = options.signedUserId || null;
		this.#phoneNumber = options.phoneNumber || '';
		this.#confirmationState = Type.isObjectLike(options.confirmationState) ? options.confirmationState : null;
		this.#sendCodeRequest = resolveCallback(options.sendCodeRequest, sendConfirmationCodeRequest);
		this.#isMobile = Browser.isMobile();
		this.#onContactConfirmed = resolveCallback(options.onContactConfirmed, () => Promise.resolve());
		this.#isSkippingDeviceConnectProvider = resolveCallback(
			options.isSkippingDeviceConnectProvider,
			() => options.hideSkipButton === true,
		);
		this.#flowIdProvider = resolveCallback(options.flowIdProvider, () => null);
		this.#canSwitchChannelProvider = resolveCallback(options.canSwitchChannelProvider, () => false);
		this.#switchChannelButton = createSwitchChannelButton(this, 'email');
		this.#canFinishProvider = resolveCallback(options.canFinishProvider, () => false);
		this.#finishButton = createFinishButton(this, (errors) => this.#setError(errors), options.onFinish);
		this.#canSwitchToCallProvider = resolveCallback(options.canSwitchToCallProvider, () => false);
		this.#switchToCallButton = createSwitchToCallButton(this);
		this.#backButton = this.#createBackBtn();
		this.#skipButton = SendNumberView.createSkipAddPhoneNumberButton(this);
		this.#input = new CodeInput({
			codeLength: 6,
			name: 'confirm_code',
			className: 'confirm-code-input --primary',
			containerClassName: 'enter-confirm-code-container',
			complete: () => {
				this.#button.setDisabled(false);
				this.#confirmCode();
			},
			input: () => {
				this.#cleanError();
			},
		});
		this.#button = this.#createConfirmCodeBtn();
		this.#timerContainer = Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-enter-code-cooldown"
				id="enter-code-cooldown-timer"
				data-testid="bx-intranet-push-otp-connect-popup-code-cooldown"
			>
			</div>
		`;
		this.#errorContainer = Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-enter-code-errors"
				role="alert"
				id="enter-code-error-container"
				data-testid="bx-intranet-push-otp-connect-popup-code-error"
			></div>
		`;
	}

	#renderTitle(): HTMLElement
	{
		return Tag.render`<span>${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_TITLE')}</span>`;
	}

	render(): HTMLElement
	{
		return this.#container.remember('view', () => {
			const stepInfo = this.getStepInfo();
			this.#isFirstView = stepInfo.current === 1;

			if (this.#isMobile)
			{
				return this.#renderMobileView();
			}

			return Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container" data-testid="bx-intranet-push-otp-connect-popup-code">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							${this.#renderTitle()}
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">
						${
							Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_DESCRIPTION', {
								'#PHONE_NUMBER#': `<strong>${this.#phoneNumber}</strong>`,
							})
						}
					</div>
					<div
						class="intranet-push-otp-connect-popup__view-enter-code-container --content-center"
						data-testid="bx-intranet-push-otp-connect-popup-code-input"
					>
							${this.#input.render()}
							${this.#errorContainer}
							${this.#timerContainer}
					</div>
					${this.#renderButtonContainer()}
				</div>
			`;
		});
	}

	getPopupWidth(): ?number
	{
		return this.#isMobile ? MOBILE_POPUP_WIDTH : null;
	}

	#renderMobileView(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile" data-testid="bx-intranet-push-otp-connect-popup-code">
				<div><div class="intranet-push-otp-connect-popup__popup-title">${this.#renderTitle()}</div>${this.renderStepIndicators()}</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_DESCRIPTION', {
						'#PHONE_NUMBER#': `<strong>${this.#phoneNumber}</strong>`,
					})}
				</div>
				<div
					class="intranet-push-otp-connect-popup__view-enter-code-container --content-center --mobile"
					data-testid="bx-intranet-push-otp-connect-popup-code-input"
				>
					${this.#input.render()}${this.#errorContainer}${this.#timerContainer}
				</div>
				${this.#renderButtonContainer()}
			</div>
		`;
	}

	/**
	 * The switch to the call opens the row the way the switch to the sms does on the call view, while
	 * the rest of the row keeps its own block. Without the switch the row stays exactly as it was.
	 */
	#renderButtonContainer(): HTMLElement
	{
		const backButton = this.#isFirstView ? '' : this.#backButton.render();
		const container = this.#canSwitchToCallProvider()
			? Tag.render`
				<div class="intranet-push-otp-connect-popup__view-button-container --call">
					${this.#switchToCallButton.render()}
					<div class="intranet-push-otp-connect-popup__view-call-navigation">
						${this.#renderSecondaryButton()}
						${backButton}
						${this.#button.render()}
					</div>
				</div>
			`
			: Tag.render`
				<div class="intranet-push-otp-connect-popup__view-button-container">
					${this.#renderSecondaryButton()}
					${backButton}
					${this.#button.render()}
				</div>
			`;
		Dom.toggleClass(container, '--mobile', this.#isMobile);

		return container;
	}

	#renderSecondaryButton(): string | HTMLElement
	{
		if (this.#isSkippingDeviceConnectProvider())
		{
			if (this.#canFinishProvider())
			{
				return this.#finishButton.render();
			}

			return this.#canSwitchChannelProvider() ? this.#switchChannelButton.render() : '';
		}

		return this.#skipButton.render();
	}

	#createConfirmCodeBtn(): Button
	{
		const button = new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_CONFIRM_BTN'),
			noCaps: true,
			size: Button.Size.MD,
			useAirDesign: true,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-code-confirm',
			},
			onclick: () => {
				if (!this.#codeSent)
				{
					return;
				}
				this.#confirmCode();
			},
		});
		button.setDisabled(true);

		return button;
	}

	sendCode(): Promise
	{
		if (!this.#canSendCode())
		{
			return Promise.resolve();
		}

		this.#cleanError();
		this.#button.setWaiting(true);
		this.#codeSent = true;
		const phoneRevision = this.#confirmationState?.getPhoneRevision();

		return this.#sendCodeRequest(this.#signedUserId, this.#flowIdProvider()).then((response) => {
			if (phoneRevision !== this.#confirmationState?.getPhoneRevision())
			{
				return;
			}

			if (isOtpConnectionSuccessful(response))
			{
				this.#applyResendDeadline(response.data);
			}
			else
			{
				this.#setError(response?.errors ?? []);
			}
			this.#button.setWaiting(false);
		}, (response) => {
			if (phoneRevision !== this.#confirmationState?.getPhoneRevision())
			{
				return;
			}

			this.#setError(response.errors);
			this.#applyResendDeadline(response.data);
			this.#button.setWaiting(false);
		}).catch((response) => {
			this.#setError(response?.errors ?? []);
			this.#button.setWaiting(false);
		});
	}

	#applyResendDeadline(data: ?Object): void
	{
		if (this.#confirmationState === null)
		{
			this.#cooldown = Type.isNumber(data?.DATE_SEND) ? data.DATE_SEND : 0;
			this.#startCooldownTimer();

			return;
		}

		const resendAt = resolveResendAt(data?.smsResendAt, data?.DATE_SEND);
		this.#confirmationState.markSmsSent(resendAt);
		this.#cooldown = resendAt === null ? 0 : getRemainingSecondsFromNow(resendAt);
		this.#startCooldownTimer();
	}

	/**
	 * Restores the resend countdown of an SMS sent before this view was shown, so a return to the
	 * view neither sends a new code nor restarts the server side interval.
	 */
	#restoreResendDeadline(): void
	{
		if (this.#confirmationState === null)
		{
			return;
		}

		const resendAt = this.#confirmationState.getSmsResendAt();
		this.#cooldown = Type.isNumber(resendAt) ? getRemainingSecondsFromNow(resendAt) : 0;

		if (this.#cooldown > 0)
		{
			this.#startCooldownTimer();

			return;
		}

		this.#showResendBtn();
	}

	#canSendCode(): boolean
	{
		return this.#cooldown <= 0 && !this.#codeSent;
	}

	#startCooldownTimer(): void
	{
		clearInterval(this.#cooldownInterval);
		if (!this.#cooldown || !this.#timerContainer)
		{
			return;
		}

		const tickTimer = () => {
			if (this.#cooldown <= 0)
			{
				this.#showResendBtn();

				return;
			}

			Dom.clean(this.#timerContainer);
			Dom.append(this.#renderTimer(), this.#timerContainer);
			this.#cooldown--;
		};

		tickTimer();
		this.#cooldownInterval = setInterval(() => {
			tickTimer();
			if (this.#cooldown < 0)
			{
				clearInterval(this.#cooldownInterval);
			}
		}, 1000);
	}

	beforeDismiss(options: Object): void
	{
		clearInterval(this.#cooldownInterval);
	}

	#showResendBtn(): void
	{
		Dom.clean(this.#timerContainer);
		Dom.append(this.#renderResendBtn(), this.#timerContainer);
	}

	#renderResendBtn(): HTMLElement
	{
		return Dom.create('a', {
			attrs: {
				href: '#',
				'data-testid': 'bx-intranet-push-otp-connect-popup-code-resend',
			},
			props: {
				className: 'intranet-push-otp-connect-popup__view-enter-code-new',
			},
			html: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RESEND_CODE'),
			events: {
				click: () => {
					this.#codeSent = false;
					this.#input.clear();
					this.sendCode();
				},
			},
		});
	}

	#renderTimer(): HTMLElement
	{
		return Tag.render`<span>${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_COOLDOWN', {
			'#SEC#': this.#cooldown,
		})}</span>`;
	}

	async #confirmCode(): void
	{
		if (this.#button.isWaiting())
		{
			return;
		}
		this.#cleanError();
		this.#button.setWaiting(true);

		try
		{
			const flowId = this.#flowIdProvider();
			let response = { status: 'success' };
			if (!this.#isContactConfirmed)
			{
				response = await BX.ajax.runAction('intranet.v2.Otp.confirmationPhoneNumber', {
					method: 'POST',
					data: {
						signedUserId: this.#signedUserId,
						code: this.#input.getValue(),
						flowId,
					},
				});
				if (!isOtpConnectionSuccessful(response))
				{
					this.#setError(response?.errors ?? []);

					return;
				}

				this.#isContactConfirmed = true;
			}

			response = await this.#onContactConfirmed(flowId) ?? response;
			if (isOtpConnectionSuccessful(response))
			{
				this.#isPhoneNumberConfirmed = true;
				this.emit(
					'onNextView',
					{
						viewCode: response.skipDeviceConnectCompleted === true
							? (response.nextViewCode ?? 'success')
							: null,
						options: {
							closeIfLast: true,
						},
					},
				);
			}
			else
			{
				this.#setError(response?.errors ?? []);
			}
		}
		catch (response)
		{
			this.#setError(response?.errors ?? []);
		}
		finally
		{
			this.#button.setWaiting(false);
		}
	}

	#setError(errors: Array): void
	{
		this.#input.setInputClass('confirm-code-input --danger');
		Dom.clean(this.#errorContainer);
		const errorList = Type.isArrayFilled(errors) ? errors : [{}];
		errorList.forEach((error) => {
			const node = Dom.create('span', {
				text: getOtpErrorMessage({ errors: [error] }),
			});
			if (Type.isStringFilled(error?.code))
			{
				node.dataset.errorCode = error.code;
			}
			Dom.append(node, this.#errorContainer);
		});
	}

	#cleanError(): void
	{
		this.#input.setInputClass('confirm-code-input --primary');
		Dom.clean(this.#errorContainer);
	}

	isPhoneNumberConfirmed(): boolean
	{
		return this.#isPhoneNumberConfirmed;
	}

	#createBackBtn(): BaseButton
	{
		return new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_BUTTON_BACK'),
			noCaps: true,
			size: Button.Size.MD,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			disabled: false,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-code-back',
			},
			onclick: () => {
				this.emit('onPreviousView', { viewCode: this.#previousViewCode });
			},
		});
	}

	beforeShow(option: Object)
	{
		this.#previousViewCode = Type.isStringFilled(option.previousViewCode) ? option.previousViewCode : null;
		this.#codeSent = this.#confirmationState !== null && this.#confirmationState.wasSmsSent();
		if (option.phoneNumber)
		{
			this.#phoneNumber = option.phoneNumber;
		}
	}

	afterShow(option: Object)
	{
		Analytics.sendEvent(Analytics.SHOW_INPUT_PHONE_CODE);
		if (!this.#codeSent)
		{
			this.sendCode();

			return;
		}

		this.#restoreResendDeadline();
	}

	afterDismiss(option: Object)
	{
		this.#container.delete('view');
		Dom.clean(this.#errorContainer);
		Dom.clean(this.#timerContainer);
		this.#cooldown = 0;
		this.#isContactConfirmed = false;
		clearInterval(this.#cooldownInterval);
		this.#input.clear();
	}

	setForceChangeMode(force: boolean): void
	{
		this.#forceChangeMode = force;
	}

	isForceChangeMode(): boolean
	{
		return this.#forceChangeMode;
	}
}
