import { Browser, Dom, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { type BaseCache, MemoryCache } from 'main.core.cache';
import { AirButtonStyle, type BaseButton, Button } from 'ui.buttons';
import { BaseView, MOBILE_POPUP_WIDTH } from './base-view';
import { PhoneFormatter } from 'ui.type';
import './css/send-number.css';
import 'main.phonenumber';
import { Analytics } from '../analytics';
import { changeAuthPhoneRequest } from '../request';
import { createFinishButton, createSwitchChannelButton } from './switch-channel-button';

export class SendNumberView extends BaseView
{
	#signedUserId: ?string;
	#phoneNumber: string;
	#isPhoneNumberConfirmed: boolean;
	#changeClicked: boolean;
	#forceChangeMode: boolean = false;
	#container: BaseCache = new MemoryCache();
	#sendButton: Button;
	#skipButton: Button;
	#titleContainer: HTMLElement;
	#errorContainer: HTMLElement;
	#isMobile: boolean;
	#changePhoneRequest: function;
	#onPhoneChange: ?(phoneNumber: string) => void;
	#nextViewResolver: ?function;
	#onContactConfirmed: (flowId: ?string) => Promise;
	#isSkippingDeviceConnectProvider: () => boolean;
	#flowIdProvider: () => ?string;
	#canSwitchChannelProvider: () => boolean;
	#switchChannelButton: Button;
	#canFinishProvider: () => boolean;
	#finishButton: Button;

	constructor(options)
	{
		super(options);
		this.#signedUserId = options.signedUserId || null;
		this.#changePhoneRequest = Type.isFunction(options.changePhoneRequest)
			? options.changePhoneRequest
			: changeAuthPhoneRequest;
		this.#onPhoneChange = options.onPhoneChange;
		this.#nextViewResolver = Type.isFunction(options.nextViewResolver) ? options.nextViewResolver : null;
		this.#phoneNumber = Type.isString(options.phoneNumber) ? PhoneFormatter.formatValue(options.phoneNumber) : '';
		this.#isPhoneNumberConfirmed = options.isPhoneNumberConfirmed === true;
		this.#changeClicked = false;
		this.#isMobile = Browser.isMobile();
		this.#onContactConfirmed = Type.isFunction(options.onContactConfirmed)
			? options.onContactConfirmed
			: () => Promise.resolve();
		this.#isSkippingDeviceConnectProvider = Type.isFunction(options.isSkippingDeviceConnectProvider)
			? options.isSkippingDeviceConnectProvider
			: () => options.hideSkipButton === true;
		this.#flowIdProvider = options.flowIdProvider || (() => null);
		this.#canSwitchChannelProvider = Type.isFunction(options.canSwitchChannelProvider)
			? options.canSwitchChannelProvider
			: () => false;
		this.#switchChannelButton = createSwitchChannelButton(this, 'email');
		this.#canFinishProvider = Type.isFunction(options.canFinishProvider)
			? options.canFinishProvider
			: () => false;
		this.#finishButton = createFinishButton(this, (errors) => this.#setError(errors), options.onFinish);
		this.#sendButton = this.#createSendBtn();
		this.#skipButton = SendNumberView.createSkipAddPhoneNumberButton(this);
		this.#titleContainer = Tag.render`
			<div class="intranet-push-otp-connect-popup__view-enter-code-subtitle">${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_SUBTITLE')}</div>
		`;
		this.#errorContainer = Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-enter-code-errors"
				data-testid="bx-intranet-push-otp-connect-popup-number-error"
			></div>
		`;
	}

	#renderTitle(): HTMLElement
	{
		return Tag.render`<span>${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_NUMBER_TITLE')}</span>`;
	}

	#renderCurrentPhoneNumber(): HTMLElement
	{
		return Tag.render`
			<div>
				<div
					class="intranet-push-otp-connect-popup__view-phone-number-value"
					data-testid="bx-intranet-push-otp-connect-popup-number-value"
				>${this.#phoneNumber}</div>
				${this.#renderChangeNumberBtn()}
				${this.#errorContainer}
			</div>
		`;
	}

	#renderInputPhoneNumber(): HTMLElement
	{
		const input = Dom.create('input', {
			attrs: {
				className: 'intranet-push-otp-connect-popup__view-phone-number-input',
				type: 'text',
				name: 'phone_number',
				'data-testid': 'bx-intranet-push-otp-connect-popup-number-input',
			},
			props: {
				value: PhoneFormatter.formatValue(this.#phoneNumber),
			},
			events: {
				input: (event) => {
					if (Type.isElementNode(event?.target))
					{
						event.target.value = PhoneFormatter.formatValue(event.target.value);
						this.#phoneNumber = event.target.value;
					}
				},
			},
		});

		if (Reflection.getClass(BX.PhoneNumber))
		{
			const phoneInput = new BX.PhoneNumber.Input({
				node: input,
			});

			// eslint-disable-next-line promise/catch-or-return
			phoneInput.waitForInitialization().then(() => {
				const countryCode = Text.encode(phoneInput.getCountryCode());

				if (countryCode)
				{
					input.placeholder = `+${countryCode}`;
				}
			});
		}

		return Tag.render`
			<div class="intranet-push-otp-connect-popup__view-phone-number-input-box">
				${this.#titleContainer}
				${input}
				${this.#errorContainer}
			</div>
		`;
	}

	#renderChangeNumberBtn(): HTMLElement
	{
		return Dom.create('a', {
			attrs: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-number-change',
			},
			props: {
				className: 'intranet-push-otp-connect-popup__view-phone-number-link',
			},
			html: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CHANGE_NUMBER_BTN'),
			events: {
				click: () => {
					this.#phoneNumber = '';
					this.#changeClicked = true;
					const container = this.render().querySelector('.intranet-push-otp-connect-popup__view-connect-container');
					Dom.clean(container);
					const inputBox = this.#renderInputPhoneNumber();
					Dom.append(inputBox, container);
					Dom.append(Tag.render`<div class="intranet-push-otp-connect-popup__view-phone-number-phone"></div>`, container);
					inputBox.querySelector('input')?.focus();
				},
			},
		});
	}

	render(): HTMLElement
	{
		return this.#container.remember('view', () => {
			if (this.#isMobile)
			{
				return this.#renderMobileView();
			}

			const shouldShowInput = this.#forceChangeMode || !Type.isStringFilled(this.#phoneNumber);

			return Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container" data-testid="bx-intranet-push-otp-connect-popup-number">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							${this.#renderTitle()}
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_NUMBER_DESC')}</div>
					<div class="intranet-push-otp-connect-popup__view-connect-container --space-between --code">
						${shouldShowInput ? this.#renderInputPhoneNumber() : this.#renderCurrentPhoneNumber()}
						<div class="intranet-push-otp-connect-popup__view-phone-number-phone"></div>
					</div>
					<div class="intranet-push-otp-connect-popup__view-button-container">
						${this.#renderSecondaryButton()}
						${this.#sendButton.render()}
					</div>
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
		const shouldShowInput = this.#forceChangeMode || !Type.isStringFilled(this.#phoneNumber);

		return Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile" data-testid="bx-intranet-push-otp-connect-popup-number">
				<div><div class="intranet-push-otp-connect-popup__popup-title">${this.#renderTitle()}</div>${this.renderStepIndicators()}</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_NUMBER_DESC')}</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container --mobile --phone">
					${shouldShowInput ? this.#renderInputPhoneNumber() : this.#renderCurrentPhoneNumber()}
					<div class="intranet-push-otp-connect-popup__view-phone-number-phone"></div>
				</div>
				<div class="intranet-push-otp-connect-popup__view-button-container --mobile">${this.#renderSecondaryButton()}${this.#sendButton.render()}</div>
			</div>
		`;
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

	#createSendBtn(): BaseButton
	{
		return new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_NEXT_BTN'),
			noCaps: true,
			size: Button.Size.MD,
			useAirDesign: true,
			disabled: false,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-number-next',
			},
			onclick: (button) => {
				if (button.isWaiting() || button.isDisabled())
				{
					return;
				}
				this.#cleanError();
				if (
					!this.#isSkippingDeviceConnectProvider()
					&& !this.#changeClicked
					&& this.#isPhoneNumberConfirmed
					&& !this.#forceChangeMode
				)
				{
					button.setWaiting(true);
					this.#onContactConfirmed(this.#flowIdProvider())
						.then(() => {
							this.emit(
								'onNextView',
								{
									viewCode: 'success',
									options: {
										phoneNumber: this.#phoneNumber,
									},
								},
							);
						})
						.catch((response) => this.#setError(response?.errors ?? []))
						.finally(() => button.setWaiting(false));

					return;
				}
				this.#sendNumber();
			},
		});
	}

	#sendNumber(): void
	{
		if (this.#sendButton.isWaiting())
		{
			return;
		}
		this.#sendButton.setWaiting(true);
		if (Type.isFunction(this.#onPhoneChange))
		{
			this.#onPhoneChange(this.#phoneNumber);
		}

		this.#changePhoneRequest(this.#signedUserId, this.#phoneNumber, this.#flowIdProvider()).then((response) => {
			if (response.data !== true)
			{
				this.#sendButton.setWaiting(false);

				return;
			}

			this.#isPhoneNumberConfirmed = false;
			this.#goToNextView();
		}, (response) => {
			this.#setError(response.errors);
			this.#sendButton.setWaiting(false);
		}).catch((response) => {
			this.#setError(response.errors);
			this.#sendButton.setWaiting(false);
		});
	}

	/**
	 * An accepted number may open a channel of its own, and only its start says which view follows.
	 */
	#goToNextView(): void
	{
		if (this.#nextViewResolver === null)
		{
			this.#sendButton.setWaiting(false);
			this.#nextView();

			return;
		}

		this.#nextViewResolver(this.#phoneNumber).then((viewCode) => {
			this.#sendButton.setWaiting(false);
			this.#nextView(viewCode);
		}).catch(() => {
			this.#sendButton.setWaiting(false);
			this.#nextView();
		});
	}

	/**
	 * A failed call start skips the call view, so the next view is told where to return.
	 */
	#nextView(code: ?string = null): void
	{
		this.emit(
			'onNextView',
			{
				viewCode: code,
				options: {
					phoneNumber: this.#phoneNumber,
					previousViewCode: this.getId(),
				},
			},
		);
	}

	#setError(errors: Array): void
	{
		Dom.clean(this.#errorContainer);
		errors.forEach((error) => {
			Dom.append(Tag.render`<span>${error.message}</span>`, this.#errorContainer);
		});
	}

	#cleanError(): void
	{
		Dom.clean(this.#errorContainer);
	}

	afterShow(option: Object): void
	{
		Analytics.sendEvent(Analytics.SHOW_INPUT_PHONE);
		this.render().querySelector('input')?.focus();
	}

	afterDismiss(option: Object): void
	{
		this.#container.delete('view');
		Dom.clean(this.#errorContainer);
	}

	setForceChangeMode(force: boolean): void
	{
		this.#forceChangeMode = force;
	}

	isForceChangeMode(): boolean
	{
		return this.#forceChangeMode;
	}

	static createSkipAddPhoneNumberButton(view): Button
	{
		return new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_SKIP_ADD_PHONE_BTN'),
			noCaps: true,
			size: Button.Size.MD,
			useAirDesign: true,
			disabled: false,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-skip-add-phone',
			},
			onclick: () => {
				BX.userOptions.del('intranet', 'require_phone_confirmation');
				if (view.isForceChangeMode())
				{
					view.emit('onParentClose');
				}
				else
				{
					view.emit(
						'onNextView',
						{
							viewCode: 'success',
						},
					);
				}
			},
		});
	}
}
