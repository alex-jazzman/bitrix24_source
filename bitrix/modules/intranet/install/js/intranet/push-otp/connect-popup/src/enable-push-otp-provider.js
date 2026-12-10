import { ajax as Ajax, Extension, Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';
import { FocusNavigator, LiveAnnouncer } from 'ui.a11y';
import { CallStatus } from 'intranet.phone-confirmation';
import { ConfirmationCallRuntime } from './confirmation-call-runtime';
import { type MessageBox } from 'ui.dialogs.messagebox';
import { ConnectPopup } from './connect-popup';
import { ConfirmationCallView } from './view/confirmation-call-view';
import { DeviceConnectedView } from './view/device-connected-view';
import { EmailEnterCodeView } from './view/email-enter-code-view';
import { EmailView } from './view/email-view';
import { EnterCodeView } from './view/enter-code-view';
import { QrView } from './view/qr-view';
import { SendNumberView } from './view/send-number-view';
import { SuccessView } from './view/success-view';
import { ReconnectQrView } from './view/reconnect-qr-view';
import { EMAIL_CHANNEL, showRemoveChannelDialog } from './remove-channel-dialog';
import { RepeatingRequest } from './repeating-request';
import { deeplinkRequest } from './request';

export class EnablePushOtpProvider
{
	#options: Object;
	#defaultTtl = 600;
	#callRuntime: ?ConfirmationCallRuntime = null;
	#isSkippingDeviceConnect: boolean = false;
	#skipDeviceConnectFlowId: ?string = null;
	#skipDeviceConnectAvailableChannels: Array<string> = [];
	#skipDeviceConnectStartPromise: ?Promise = null;
	#skipDeviceConnectConfirmedChannel: ?string = null;
	#skipDeviceConnectCompletionPromise: ?Promise = null;
	#isSkipDeviceConnectCompleted: boolean = false;
	#isConnectionCompleted: boolean = false;
	#popupOpener: ?HTMLElement = null;
	#popup: ?ConnectPopup = null;

	constructor(options)
	{
		this.#options = options || {};
	}

	appConnectingHandler(params: Object): Promise
	{
		const initParams = {};
		if (params?.device)
		{
			initParams.deviceInfo = params.device;
		}

		if (params?.startTimestamp)
		{
			initParams.startTimestamp = params?.startTimestamp ?? 0;
		}

		const data = {
			secret: params.secret,
			type: 'push',
			sync1: params.code,
			sync2: '',
			signedUserId: params.signedUserId,
			initParams,
		};

		return Ajax.runAction(
			'intranet.v2.Otp.setupPushOtp',
			{
				mode: 'ajax',
				method: 'POST',
				data,
			},
		);
	}

	#createQrView(): QrView
	{
		return new QrView({
			signedUserId: this.#options.signedUserId,
			pullConfig: this.#options.pullConfig,
			linkProvider: this.#options?.linkProvider ?? (() => deeplinkRequest(this.#options.intent, this.#defaultTtl)),
			repeatingRequest: this.#options?.repeatingRequest ?? new RepeatingRequest(this.#defaultTtl * 1000),
			pullClientProvider: this.#options?.pullClientProvider,
			callback: this.#options?.appConnectingProvider ?? this.appConnectingHandler,
			finishOnAppConnected: this.#options.mandatoryLoginMode === true,
			onAppConnected: (view) => {
				this.#isConnectionCompleted = true;
				this.#options?.events?.onAppConnected?.(view);
			},
			onSkipDeviceConnect: this.#options.canSkipDeviceConnect === true
				? this.startSkipDeviceConnect.bind(this)
				: null,
			id: 'qr',
		});
	}

	#createConnectedView(): DeviceConnectedView
	{
		return new DeviceConnectedView({
			id: 'connected',
		});
	}

	#createSendEmailView(): EmailView
	{
		return new EmailView({
			id: 'email',
			signedUserId: this.#options.signedUserId,
			email: this.#options.email,
			flowIdProvider: () => this.#skipDeviceConnectFlowId,
			isSkippingDeviceConnectProvider: () => this.#isSkippingDeviceConnect,
			canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('phone'),
			canFinishProvider: () => !this.#hasPhoneChannel(),
		});
	}

	#createEmailEnterCodeView(): EmailEnterCodeView
	{
		return new EmailEnterCodeView({
			id: 'emailCode',
			signedUserId: this.#options.signedUserId,
			email: this.#options.email,
			flowIdProvider: () => this.#skipDeviceConnectFlowId,
			onContactConfirmed: (flowId) => this.#onSkipContactConfirmed('email', flowId),
			canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('phone'),
		});
	}

	#createSendNumberView(): SendNumberView
	{
		const runtime = this.#callRuntime;
		// Without the sms the failed start keeps the user on the call view, with its error and its retry.
		const failedStartViewCode = this.#canSendSms() ? 'code' : 'call';

		return new SendNumberView({
			signedUserId: this.#options.signedUserId,
			phoneNumber: this.#options.phoneNumber,
			isPhoneNumberConfirmed: this.#options.isPhoneNumberConfirmed,
			changePhoneRequest: this.#options.changePhoneRequest,
			onPhoneChange: (phoneNumber) => runtime?.invalidateForPhoneNumber(phoneNumber),
			nextViewResolver: runtime === null
				? null
				: (phoneNumber) => runtime.restartForPhoneNumber(phoneNumber)
					.then((isCallStarted) => (isCallStarted ? 'call' : failedStartViewCode)),
			flowIdProvider: () => this.#skipDeviceConnectFlowId,
			onContactConfirmed: (flowId) => this.#onSkipContactConfirmed('phone', flowId),
			isSkippingDeviceConnectProvider: () => this.#isSkippingDeviceConnect,
			canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('email'),
			canFinishProvider: () => this.#canFinishSkipDeviceConnect(),
			onFinish: () => this.completeSkipDeviceConnect(this.#skipDeviceConnectConfirmedChannel),
			id: 'number',
		});
	}

	#createConfirmationCallView(): ConfirmationCallView
	{
		const runtime = this.#callRuntime;
		const callView = new ConfirmationCallView({
			id: 'call',
			callAttempt: this.#options.callAttempt,
			canSwitchToSms: this.#canSendSms(),
			phoneNumberProvider: () => runtime.getState().getPhoneNumber(),
		});

		callView.subscribe('onRetryCall', () => {
			callView.setRetryWaiting(true);
			const popup = this.#popup;
			const retry = runtime.getState().isCompleted() && popup !== null
				? this.completeSkipDeviceConnect('phone')
					.then((response) => this.#finishPhoneConfirmation(
						popup,
						callView,
						response?.nextViewCode,
					))
				: runtime.start();
			retry
				.then(() => callView.setRetryWaiting(false))
				.catch(() => callView.setRetryWaiting(false));
		});
		callView.subscribe('onSwitchToSms', () => runtime.switchToSms());
		callView.subscribe('onCallExpired', () => {
			if (runtime.reachDeadline())
			{
				callView.setRenewing();
			}
		});

		return callView;
	}

	#hasConfirmationCall(): boolean
	{
		return this.#options.canConfirmByCall === true;
	}

	#canSendSms(): boolean
	{
		return this.#options.canSendSms === true;
	}

	#hasPhoneChannel(): boolean
	{
		return this.#canSendSms() || this.#hasConfirmationCall();
	}

	/**
	 * The code screen belongs to the list only while the sms is reachable: it sends the code itself
	 * as soon as it is shown, and an administrator who turned the sms off must not receive one.
	 */
	#createPhoneViewList(forceChangeMode: boolean = false): Array
	{
		this.#callRuntime = this.#hasConfirmationCall()
			? new ConfirmationCallRuntime({
				signedUserId: this.#options.signedUserId,
				api: this.#options.callApi,
				createCoordinator: this.#options.createCallCoordinator,
				resolveCompletion: () => ({ flowId: this.#skipDeviceConnectFlowId }),
			})
			: null;

		const sendNumberView = this.#createSendNumberView();
		sendNumberView.setForceChangeMode(forceChangeMode);

		const phoneViewList = [sendNumberView];
		if (this.#callRuntime !== null)
		{
			phoneViewList.push(this.#createConfirmationCallView());
		}

		if (this.#canSendSms())
		{
			const enterCodeView = this.#createEnterCodeView();
			enterCodeView.setForceChangeMode(forceChangeMode);
			phoneViewList.push(enterCodeView);
		}

		return phoneViewList;
	}

	#createEnterCodeView(): EnterCodeView
	{
		const runtime = this.#callRuntime;
		const enterCodeView = new EnterCodeView({
			id: 'code',
			signedUserId: this.#options.signedUserId,
			phoneNumber: this.#options.phoneNumber,
			confirmationState: runtime === null ? this.#options.confirmationState : runtime.getState(),
			flowIdProvider: () => this.#skipDeviceConnectFlowId,
			onContactConfirmed: (flowId) => this.#onSkipContactConfirmed('phone', flowId),
			isSkippingDeviceConnectProvider: () => this.#isSkippingDeviceConnect,
			canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('email'),
			canFinishProvider: () => this.#canFinishSkipDeviceConnect(),
			onFinish: () => this.completeSkipDeviceConnect(this.#skipDeviceConnectConfirmedChannel),
			canSwitchToCallProvider: () => runtime !== null && !runtime.getState().isCompleted(),
		});

		if (runtime !== null)
		{
			enterCodeView.subscribe('onSwitchToCall', () => runtime.switchToCall());
			// A confirmed factor closes the call attempt the user left behind.
			enterCodeView.subscribe('onNextView', () => {
				if (enterCodeView.isPhoneNumberConfirmed())
				{
					runtime.confirmBySms();
				}
			});
		}

		return enterCodeView;
	}

	#createSuccessView(): SuccessView
	{
		return new SuccessView({
			id: 'success',
			excludeFromSteps: true,
		});
	}

	#createReconnectQrView(): ReconnectQrView
	{
		return new ReconnectQrView({
			id: 'reconnectQr',
			excludeFromSteps: true,
			deviceName: this.#options.deviceName,
			devicePlatform: this.#options.devicePlatform,
			signedUserId: this.#options.signedUserId,
			intent: this.#options.intent,
			pullConfig: this.#options.pullConfig,
			callback: this.appConnectingHandler,
		});
	}

	reconnectDevice(): ConnectPopup
	{
		return this.#createConnectPopup([
			this.#createReconnectQrView(),
			this.#createSuccessView(),
		]);
	}

	create(code: ?string): ConnectPopup
	{
		const viewList = [
			this.#createQrView(),
			this.#createConnectedView(),
			this.#createSendEmailView(),
			this.#createEmailEnterCodeView(),
			...this.#createPhoneViewList(),
			this.#createSuccessView(),
		];

		return this.#createConnectPopup(viewList, code);
	}

	onlySmsOtpConfirm(): ConnectPopup
	{
		const viewList = [
			this.#createEnterCodeView(),
		];

		return this.#createConnectPopup(viewList);
	}

	onlySmsOtpChange(): ConnectPopup
	{
		return this.#createConnectPopup(this.#createPhoneViewList(true));
	}

	onlyEmailOtpChange(): ConnectPopup
	{
		const sendEmailView = this.#createSendEmailView();
		const enterCode = this.#createEmailEnterCodeView();
		const viewList = [
			sendEmailView,
			enterCode,
		];

		const popup = this.#createConnectPopup(viewList);
		sendEmailView.setForceChangeMode(true);

		return popup;
	}

	removeChannel(channel: string): Promise<MessageBox>
	{
		return showRemoveChannelDialog({
			channel,
			channelValue: this.#getChannelValue(channel),
			signedUserId: this.#options.signedUserId,
			onRemoved: () => this.#forgetChannelValue(channel),
			onClose: () => this.#options?.events?.onPopupClose?.(),
		});
	}

	onlyPushOtp(): ConnectPopup
	{
		if (this.#options.canSkipDeviceConnect === true)
		{
			return this.full();
		}

		const viewList = this.#options.mandatoryLoginMode === true
			? [this.#createQrView(), this.#createSuccessView()]
			: [this.#createQrView(), this.#createConnectedView()];

		return this.#createConnectPopup(viewList);
	}

	full(): ConnectPopup
	{
		this.#isConnectionCompleted = false;
		const viewList = [
			this.#createQrView(),
			this.#createConnectedView(),
		];

		if (this.#options.canSendEmail === true)
		{
			viewList.push(this.#createSendEmailView(), this.#createEmailEnterCodeView());
		}

		if (this.#hasPhoneChannel())
		{
			viewList.push(...this.#createPhoneViewList());
		}

		viewList.push(this.#createSuccessView());

		if (this.#options.enablePostConnectFlow !== false)
		{
			if (this.#isForeignProfileTarget())
			{
				return this.#createConnectPopup(viewList);
			}

			const popup = this.#createConnectPopup(viewList, null, { skipDefaultOnClose: true });

			popup.subscribe('onClose', () => {
				const isConnectionCompleted = this.isConnectionCompleted();
				this.cancelSkipDeviceConnect();
				if (isConnectionCompleted)
				{
					this.openOtpSettingsWithTooltip();
				}
				else
				{
					this.#options?.events?.onPopupClose?.();
				}
			});

			return popup;
		}

		return this.#createConnectPopup(viewList);
	}

	openOtpSettingsWithTooltip(): void
	{
		const settingsUrl = this.#getCurrentUserSettingsUrl();
		if (!settingsUrl)
		{
			return;
		}

		sessionStorage.setItem('showRecoveryCodesTooltip', 'Y');

		const topSlider = SidePanel.Instance.getTopSlider();
		if (topSlider?.url.startsWith(settingsUrl))
		{
			top.BX.Event.EventEmitter.emit('BX.Intranet.Security:shouldOpen2FaSlider');

			return;
		}

		SidePanel.Instance.open(settingsUrl, {
			events: {
				onOpen: () => {
					EventEmitter.subscribeOnce('BX.Intranet.Security:onChangePage', (event) => {
						if (event.data.page === 'otpConnected')
						{
							EventEmitter.emit('BX.Intranet.Security:shouldOpen2FaSlider');
						}
					});
				},
			},
		});
	}

	startSkipDeviceConnect(): Promise
	{
		const startPromise = Promise.resolve(Ajax.runAction('intranet.v2.Otp.startSkipDeviceConnect', {
			method: 'POST',
			data: this.#options.signedUserId ? { signedUserId: this.#options.signedUserId } : {},
		})).then(async (response) => {
			const flowId = response?.data?.flowId;
			if (!Type.isStringFilled(flowId))
			{
				throw new Error('Skip device connect flow was not started');
			}

			const availableChannels = Array.isArray(response?.data?.availableChannels)
				? response.data.availableChannels
				: [response?.data?.channel]
			;
			const supportedChannels = availableChannels.filter(
				(channel) => this.#isSkipDeviceConnectChannelSupported(channel),
			);
			const responseChannel = response?.data?.channel;
			const channel = supportedChannels.includes(responseChannel)
				? responseChannel
				: supportedChannels[0]
			;
			if (!channel)
			{
				await this.#cancelSkipDeviceConnectFlow(flowId);

				throw new Error('No supported skip device connect channel is available');
			}

			this.#isSkippingDeviceConnect = true;
			this.#skipDeviceConnectFlowId = flowId;
			this.#skipDeviceConnectAvailableChannels = supportedChannels;
			this.#skipDeviceConnectConfirmedChannel = null;
			this.#skipDeviceConnectCompletionPromise = null;
			this.#isSkipDeviceConnectCompleted = false;

			return {
				...response,
				data: {
					...response.data,
					channel,
					availableChannels: supportedChannels,
				},
			};
		});
		this.#skipDeviceConnectStartPromise = startPromise;
		const clearStartPromise = () => {
			if (this.#skipDeviceConnectStartPromise === startPromise)
			{
				this.#skipDeviceConnectStartPromise = null;
			}
		};
		startPromise.then(clearStartPromise, clearStartPromise);

		return startPromise;
	}

	completeSkipDeviceConnect(confirmedChannel: ?string = null): Promise
	{
		if (!this.#isSkippingDeviceConnect || !this.#skipDeviceConnectFlowId)
		{
			return Promise.resolve();
		}

		if (this.#skipDeviceConnectCompletionPromise)
		{
			return this.#skipDeviceConnectCompletionPromise;
		}

		const flowId = this.#skipDeviceConnectFlowId;
		const completionPromise = Promise.resolve(Ajax.runAction('intranet.v2.Otp.completeSkipDeviceConnect', {
			method: 'POST',
			data: {
				flowId,
				...(this.#options.signedUserId ? { signedUserId: this.#options.signedUserId } : {}),
			},
		})).then((response) => {
			if (!this.#isSkippingDeviceConnect || this.#skipDeviceConnectFlowId !== flowId)
			{
				return { ...response, status: 'canceled' };
			}

			this.#isSkipDeviceConnectCompleted = true;
			this.#isConnectionCompleted = true;

			return {
				...response,
				skipDeviceConnectCompleted: true,
				nextViewCode: 'success',
			};
		}).catch((response) => {
			if (!this.#isSkippingDeviceConnect || this.#skipDeviceConnectFlowId !== flowId)
			{
				return { status: 'canceled' };
			}

			throw response;
		}).finally(() => {
			if (this.#skipDeviceConnectCompletionPromise === completionPromise)
			{
				this.#skipDeviceConnectCompletionPromise = null;
			}
		});
		this.#skipDeviceConnectCompletionPromise = completionPromise;

		return completionPromise;
	}

	#onSkipContactConfirmed(confirmedChannel: string, flowId: ?string): Promise
	{
		if (
			!this.#isSkippingDeviceConnect
			|| !flowId
			|| this.#skipDeviceConnectFlowId !== flowId
		)
		{
			return Promise.resolve();
		}

		this.#skipDeviceConnectConfirmedChannel = confirmedChannel;
		if (
			confirmedChannel === 'email'
			&& this.#skipDeviceConnectAvailableChannels.includes('phone')
		)
		{
			return Promise.resolve({ status: 'success' });
		}

		return this.completeSkipDeviceConnect(confirmedChannel);
	}

	#canFinishSkipDeviceConnect(): boolean
	{
		return this.#isSkippingDeviceConnect
			&& !this.#isSkipDeviceConnectCompleted
			&& this.#skipDeviceConnectConfirmedChannel !== null;
	}

	isConnectionCompleted(): boolean
	{
		return this.#isConnectionCompleted;
	}

	cancelSkipDeviceConnect(): void
	{
		if (this.#skipDeviceConnectStartPromise)
		{
			this.#skipDeviceConnectStartPromise.then(
				() => this.cancelSkipDeviceConnect(),
				() => {},
			);

			return;
		}

		if (!this.#isSkippingDeviceConnect || !this.#skipDeviceConnectFlowId)
		{
			return;
		}

		const flowId = this.#skipDeviceConnectFlowId;
		const isCompleted = this.#isSkipDeviceConnectCompleted;
		this.#isSkippingDeviceConnect = false;
		this.#isSkipDeviceConnectCompleted = false;
		this.#skipDeviceConnectFlowId = null;
		this.#skipDeviceConnectAvailableChannels = [];
		this.#skipDeviceConnectConfirmedChannel = null;
		this.#skipDeviceConnectCompletionPromise = null;
		if (!isCompleted)
		{
			this.#cancelSkipDeviceConnectFlow(flowId);
		}
	}

	#cancelSkipDeviceConnectFlow(flowId: string): Promise
	{
		return Ajax.runAction('intranet.v2.Otp.cancelSkipDeviceConnect', {
			method: 'POST',
			data: {
				flowId,
				...(this.#options.signedUserId ? { signedUserId: this.#options.signedUserId } : {}),
			},
		}).catch(() => {});
	}

	resumeOtpRequest(): Promise
	{
		return BX.ajax.runAction(
			'intranet.v2.Otp.resumeOtp',
			{
				mode: 'ajax',
				method: 'POST',
				data: {
					signedUserId: this.#options.signedUserId,
				},
			},
		);
	}

	#createConnectPopup(viewList: Array, viewCode: string = null, options: Object = {}): ConnectPopup
	{
		this.#popupOpener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
			? document.activeElement
			: null;

		const popup = new ConnectPopup({
			viewList,
			viewCode,
		});

		this.#bindConfirmationCall(popup);

		if (options.skipDefaultOnClose !== true)
		{
			popup.subscribe('onClose', () => {
				this.cancelSkipDeviceConnect();
				this.#options?.events?.onPopupClose?.();
			});
		}

		return popup;
	}

	#bindConfirmationCall(popup: ConnectPopup): void
	{
		this.#popup = popup;
		const runtime = this.#callRuntime;
		this.#callRuntime = null;
		if (runtime === null)
		{
			return;
		}

		const callView = popup.getViewByCode('call');
		runtime.setEvents({
			onAttempt: (attempt) => callView.setCallAttempt(attempt),
			onRenewal: () => callView.setRenewing(),
			onFailure: (status) => {
				if (status === CallStatus.Expired)
				{
					callView.setExpired();

					return;
				}

				callView.setError();
			},
			onConfirmed: () => {
				this.completeSkipDeviceConnect('phone')
					.then((response) => this.#finishPhoneConfirmation(popup, callView, response?.nextViewCode))
					.catch(() => callView.setError())
				;
			},
		});

		popup.subscribe('onClose', () => runtime.release());
	}

	/**
	 * A call confirms the same factor the SMS view does, so the popup skips the code step entirely.
	 * Nothing here comes from a user action, so the result is announced and the focus is handed over
	 * before the content that holds it is replaced.
	 */
	#finishPhoneConfirmation(popup: ConnectPopup, callView: ConfirmationCallView, viewCode: ?string = null): void
	{
		LiveAnnouncer.announce(Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_CONFIRMED_ANNOUNCE'));

		const nextView = popup.getViewByCode(viewCode ?? 'success');
		const popupContainer = callView.render().closest('.popup-window');

		if (nextView === null)
		{
			this.#focusPopupOpener();
			popup.close();

			return;
		}

		if (popupContainer === null)
		{
			popup.changeView(nextView);

			return;
		}

		FocusNavigator.focusContainer(popupContainer);
		popup.changeView(nextView);

		const nextContent = nextView.render();
		FocusNavigator.focusContainer(nextContent.isConnected ? nextContent : popupContainer);
	}

	#focusPopupOpener(): void
	{
		const opener = this.#popupOpener;
		this.#popupOpener = null;

		if (opener !== null && opener.isConnected)
		{
			FocusNavigator.focusTarget(opener);
		}
	}

	#getCurrentUserSettingsUrl(): string
	{
		return Extension.getSettings('intranet.push-otp.connect-popup')?.get('settingsUrl') ?? '';
	}

	#canSwitchSkipDeviceConnectChannel(channel: string): boolean
	{
		return this.#isSkippingDeviceConnect
			&& !this.#isSkipDeviceConnectCompleted
			&& this.#skipDeviceConnectAvailableChannels.includes(channel)
		;
	}

	#isSkipDeviceConnectChannelSupported(channel: string): boolean
	{
		return (channel === 'phone' && this.#hasPhoneChannel())
			|| (channel === 'email' && this.#options.canSendEmail === true)
		;
	}

	#getCurrentUserId(): number
	{
		return Number(Extension.getSettings('intranet.push-otp.connect-popup')?.get('userId') ?? 0);
	}

	#isForeignProfileTarget(): boolean
	{
		const targetUserId = Number(this.#options.userId);

		return targetUserId > 0 && this.#getCurrentUserId() !== targetUserId;
	}

	#getChannelValue(channel: string): string
	{
		const value = channel === EMAIL_CHANNEL ? this.#options.email : this.#options.phoneNumber;

		return Type.isStringFilled(value) ? value : '';
	}

	#forgetChannelValue(channel: string): void
	{
		if (channel === EMAIL_CHANNEL)
		{
			this.#options.email = '';

			return;
		}

		this.#options.phoneNumber = '';
	}
}
