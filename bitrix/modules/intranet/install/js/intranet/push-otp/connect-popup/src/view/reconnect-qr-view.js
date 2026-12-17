import { Browser, Loc, Tag, Type, Dom, Text } from 'main.core';
import { Loader } from 'main.loader';
import 'main.qrcode';
import './css/reconnect-qr-view.css';
import './css/qr-view.css';
import { PullClient } from 'pull.client';
import { BaseView, MOBILE_POPUP_WIDTH } from './base-view';
import { Button, AirButtonStyle } from 'ui.buttons';
import 'ui.icon-set.outline';
import { deeplinkRequest } from '../request';
import { RepeatingRequest } from '../repeating-request';
import { Analytics } from '../analytics';
import { makeQrCodeTo } from '../util';
import { getOtpErrorMessage, isOtpConnectionSuccessful } from '../otp-error.ts';

export const getReconnectQrViewPopupWidth = (isMobile) => (isMobile ? MOBILE_POPUP_WIDTH : null);

export class ReconnectQrView extends BaseView
{
	#signedUserId: ?string;
	#pullConfig: Object;
	#callback: function;
	#intent: string;
	#deviceName: string;
	#devicePlatform: string;
	#qrContainer: HTMLElement;
	#loader: Loader;
	#openAppButton: Button;
	#deeplink: string = '';
	#isMobile: boolean;
	#isQrRevealed: boolean = false;
	#pull: ?PullClient = null;
	#unsubscribePull: ?Function = null;
	#repeatingRequest: RepeatingRequest;
	#defaultTtl: number = 600;
	#activationErrorContainer: HTMLElement;

	constructor(options)
	{
		super(options);
		this.#signedUserId = options.signedUserId || null;
		this.#pullConfig = Type.isObject(options.pullConfig) ? options.pullConfig : {};
		this.#callback = Type.isFunction(options.callback) ? options.callback : () => {};
		this.#intent = options.intent || '';
		this.#deviceName = options.deviceName || '';
		this.#devicePlatform = options.devicePlatform || '';
		this.#isMobile = Browser.isMobile();
		this.#qrContainer = Tag.render`<div class="intranet-push-otp-connect-popup__qr-container"></div>`;
		this.#repeatingRequest = new RepeatingRequest(this.#defaultTtl * 1000);
		this.#loader = new Loader({
			target: this.#qrContainer,
			mode: 'inline',
			size: 120,
		});
		this.#openAppButton = this.#createOpenAppButton();
		this.#activationErrorContainer = Tag.render`
			<div
				class="intranet-push-otp-connect-popup-alert-text"
				data-testid="bx-intranet-push-otp-connect-popup-activation-error"
				role="alert"
			></div>
		`;
	}

	render(): HTMLElement
	{
		if (this.#isMobile)
		{
			return this.#renderMobileView();
		}

		this.#renderQRPlaceholder();

		const deviceIconClass = this.#devicePlatform.toLowerCase() === 'ios'
			? 'intranet-push-otp-connect-popup__reconnect-device-icon'
			: 'intranet-push-otp-connect-popup__reconnect-device-icon --android';

		return Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container">
				<div class="intranet-push-otp-connect-popup__popup-title">
					${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_TITLE')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_DESC')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container">
					<div>${this.#qrContainer}</div>
					<div class="intranet-push-otp-connect-popup__view-guide-connect">
						<ol class="intranet-push-otp-connect-popup-ol-list">
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-1">
								${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_STEP_1')}
							</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-2">
								${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_STEP_2')}
								<div class="intranet-push-otp-connect-popup__reconnect-device-name">
									<i class="${deviceIconClass}"></i>
									${Text.encode(this.#deviceName)}
								</div>
							</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-3">
								${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_STEP_3')}
							</li>
						</ol>
						<div class="intranet-push-otp-connect-popup-alert">
							<div class="ui-icon-set --o-alert"></div>
							<div class="intranet-push-otp-connect-popup-alert-text">
								${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_QR_WARNING')}
							</div>
						</div>
					</div>
				</div>
				${this.#activationErrorContainer}
				<div class="intranet-push-otp-connect-popup__view-button-container --center">
					${this.#createRemindLaterButton().render()}
				</div>
			</div>
		`;
	}

	getPopupWidth(): ?number
	{
		return getReconnectQrViewPopupWidth(this.#isMobile);
	}

	#renderMobileView(): HTMLElement
	{
		return Tag.render`
			<div data-testid="bx-intranet-push-otp-connect-popup-reconnect-mobile" class="intranet-push-otp-connect-popup__view-container --mobile">
				<div class="intranet-push-otp-connect-popup__popup-title">
					${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_TITLE')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_MOBILE_DESC')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container --mobile">
					<div class="intranet-push-otp-connect-popup__mobile-phone"></div>
					<div class="intranet-push-otp-connect-popup__open-app-button-container">
						${this.#openAppButton.render()}
					</div>
				</div>
				${this.#activationErrorContainer}
				<div class="intranet-push-otp-connect-popup__view-button-container --center">
					${this.#createRemindLaterButton().render()}
				</div>
			</div>
		`;
	}

	#createOpenAppButton(): Button
	{
		const button = new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_OPEN_APP_BTN'),
			className: 'intranet-push-otp-connect-popup__open-app-button',
			noCaps: true,
			size: Button.Size.MD,
			useAirDesign: true,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-reconnect-open-app-button',
			},
			onclick: () => {
				if (!Type.isStringFilled(this.#deeplink))
				{
					return;
				}

				Analytics.sendEventWithCSection(Analytics.RECONNECT_CLICK, 'app');
				window.open(this.#deeplink, '_blank');
			},
		});
		button.setDisabled(true);

		return button;
	}

	#renderQRPlaceholder(): void
	{
		if (this.#isQrRevealed || this.#qrContainer.children.length > 0)
		{
			return;
		}

		const placeholder = Tag.render`<i class="intranet-push-otp-connect-popup__reconnect-qr-placeholder-image">`;
		const showButton = new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_SHOW_QR_BTN'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE_ACCENT_2,
			onclick: () => {
				Analytics.sendEventWithCSection(Analytics.RECONNECT_CLICK, 'qr');
				this.#revealQr();
			},
		});
		const qrIcon = Tag.render`<div class="intranet-push-otp-connect-popup__qr-icon ui-icon-set --o-qr-code">`;

		Dom.append(qrIcon, placeholder);
		showButton.renderTo(placeholder);
		Dom.append(placeholder, this.#qrContainer);
	}

	#revealQr(): void
	{
		if (this.#isQrRevealed)
		{
			return;
		}
		this.#isQrRevealed = true;

		Analytics.sendEvent(Analytics.RECONNECT_SHOW_QR);

		Dom.clean(this.#qrContainer);

		this.#subscribeToScanQr();
		this.#repeatingRequest.start(this.#fetchQrCode.bind(this));
	}

	#fetchQrCode(): Promise
	{
		if (this.#isMobile)
		{
			this.#deeplink = '';
			this.#openAppButton.setDisabled(true);
		}
		else
		{
			Dom.clean(this.#qrContainer);
			this.#loader.show();
		}

		return deeplinkRequest(this.#intent, this.#defaultTtl)
			.then((response) => {
				const link = response.data?.link;
				if (this.#isMobile)
				{
					this.#deeplink = Type.isStringFilled(link) ? link : '';
					this.#openAppButton.setDisabled(!Type.isStringFilled(this.#deeplink));
				}
				else if (link)
				{
					makeQrCodeTo(this.#qrContainer, link);
				}
				this.#loader.hide();
			})
			.catch(() => {
				this.#deeplink = '';
				this.#openAppButton.setDisabled(true);
				this.#loader.hide();
			});
	}

	#subscribeToScanQr(): void
	{
		if (this.#unsubscribePull)
		{
			return;
		}

		this.#pull = new PullClient();
		this.#unsubscribePull = this.#pull.subscribe({
			moduleId: 'security',
			command: 'pushOtpCode',
			callback: async (params) => {
				const scanParams = { ...params, signedUserId: this.#signedUserId };
				this.#activationErrorContainer.textContent = '';
				try
				{
					const response = await this.#callback(scanParams);
					if (!isOtpConnectionSuccessful(response))
					{
						this.#activationErrorContainer.textContent = getOtpErrorMessage(response);

						return;
					}

					Analytics.sendEvent(Analytics.RECONNECT_DEVICE_SUCCESS);
					this.emit('onNextView', { viewCode: '' });
				}
				catch (error)
				{
					this.#activationErrorContainer.textContent = getOtpErrorMessage(error);
				}
				finally
				{
					this.#loader.hide();
				}
			},
		});
		this.#pull.start(this.#pullConfig);
	}

	#createRemindLaterButton(): Button
	{
		return new Button({
			text: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_REMIND_LATER_BTN'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			onclick: () => {
				Analytics.sendEventWithCSection(Analytics.RECONNECT_CLICK, 'later');
				this.emit('onParentClose');
			},
		});
	}

	afterShow(option: Object): void
	{
		Analytics.sendEvent(Analytics.SHOW_RECONNECT_DEVICE);

		if (this.#isMobile)
		{
			this.#subscribeToScanQr();
			this.#repeatingRequest.start(this.#fetchQrCode.bind(this));
		}
	}

	beforeDismiss(option: Object): void
	{
		this.#repeatingRequest.stop();

		if (this.#unsubscribePull)
		{
			this.#unsubscribePull();
			this.#unsubscribePull = null;
		}

		this.#pull?.stop();
		this.#pull = null;
	}
}
