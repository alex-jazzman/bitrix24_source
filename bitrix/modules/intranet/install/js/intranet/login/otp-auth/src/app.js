import { Browser, Dom, Loc, Runtime, Type } from 'main.core';
import { defineAsyncComponent, markRaw } from 'ui.vue3';
import { PullClient } from 'pull.client';
import { CallStatus, PhoneConfirmationState } from 'intranet.phone-confirmation';
import { ConfirmationCallRuntime } from './confirmation-call-runtime';
import { MessengerConfirmRuntime } from 'intranet.login.otp-auth.messenger-confirm';
import { LegacyOtp } from './components/legacy-otp';
import { PushOtp } from './components/push-otp';
import { AlternativeMethods } from './components/alternative-methods';
import { Sms } from './components/sms';
import { Email } from './components/email';
import { RecoveryCodes } from './components/recovery-codes';
import { RecoverAccess } from './components/recover-access';
import { ApplicationOfflineCode } from './components/application-offline-code';
import { Captcha } from './components/captcha';
import { PhoneCallUnavailable } from './components/phone-call-unavailable';
import { MessengerConfirm } from './components/messenger-confirm';
import { usePushOtpStore } from './store/push-otp-store';
import { configureOtpAnalytics } from './analytics';

const PHONE_CALL_EXTENSION = 'intranet.login.otp-auth.phone-call';

/**
 * The call screen carries the QR generator and its own design system dependencies, and it is
 * reachable only after the user asks for the phone channel, so the login page never loads it upfront.
 * The loader of the platform deduplicates a request by the extension name, so nothing is cached here.
 */
const loadPhoneCallScreen = (): Promise => Runtime.loadExtension(PHONE_CALL_EXTENSION);

// Holds the place of the call screen while its extension travels, so the card is never blank.
const createPhoneCallScreenFallback = (messageId: string, role: string): Object => ({
	computed: {
		message(): string
		{
			return this.$Bitrix.Loc.getMessage(messageId);
		},
	},
	template: `
		<div
			class="intranet-otp-phone-call-fallback"
			role="${role}"
			data-testid="bx-intranet-2fa-phone-call-fallback"
		>{{ message }}</div>
	`,
});

// @vue/component
export const Main = {
	components: {
		LegacyOtp,
		PushOtp,
		AlternativeMethods,
		ApplicationOfflineCode,
		Sms,
		PhoneCall: defineAsyncComponent({
			loader: async () => (await loadPhoneCallScreen()).PhoneCall,
			loadingComponent: createPhoneCallScreenFallback('INTRANET_AUTH_OTP_CALL_STATUS_STARTING', 'status'),
			errorComponent: createPhoneCallScreenFallback('INTRANET_AUTH_OTP_CALL_ERROR', 'alert'),
		}),
		PhoneCallUnavailable,
		Email,
		RecoveryCodes,
		RecoverAccess,
		Captcha,
		MessengerConfirm,
	},
	props: {
		rootNode: {
			type: HTMLElement,
			default: null,
		},
		pushOtpConfig: {
			type: Object,
			default: null,
		},
		authUrl: {
			type: String,
			default: '',
		},
		authOtpHelpLink: {
			type: String,
			default: '',
		},
		helpButtonConfigByStep: {
			type: Object,
			default: () => ({}),
		},
		authLoginUrl: {
			type: String,
			default: '',
		},
		backButtonLabel: {
			type: String,
			default: '',
		},
		rememberOtp: {
			type: Boolean,
			default: false,
		},
		captchaCode: {
			type: String,
			default: '',
		},
		notShowLinks: {
			type: Boolean,
			default: false,
		},
		canLoginBySms: {
			type: Boolean,
			default: false,
		},
		canLoginByEmail: {
			type: Boolean,
			default: false,
		},
		canLoginByCall: {
			type: Boolean,
			default: false,
		},
		isRecoveryCodesEnabled: {
			type: Boolean,
			default: false,
		},
		isDeviceConnectSkipped: {
			type: Boolean,
			default: false,
		},
		maskedUserAuthPhoneNumber: {
			type: String,
			default: '',
		},
		maskedUserAuthEmail: {
			type: String,
			default: '',
		},
		recoveryCodesHelpLink: {
			type: String,
			default: '',
		},
		userDevice: {
			type: Object,
			default: null,
		},
		userData: {
			type: Object,
			default: null,
		},
		accountChangeUrl: {
			type: String,
			default: '',
		},
		currentStep: {
			type: String,
			default: '',
		},
		smsSendState: {
			type: Object,
			default: null,
		},
		showPushOtpFailureDetails: {
			type: Boolean,
			default: false,
		},
		canUseMessengerConfirm: {
			type: Boolean,
			default: false,
		},
		errorMessageText: {
			type: String,
			default: null,
		},
		canSendRequestRecoverAccess: {
			type: Boolean,
			default: true,
		},
		userId: {
			type: Number,
			default: 0,
		},
		callApi: {
			type: Object,
			default: null,
		},
		createCallCoordinator: {
			type: Function,
			default: null,
		},
		loginFinisher: {
			type: Function,
			default: null,
		},
	},
	setup(): Object
	{
		const pushOtpStore = usePushOtpStore();

		return {
			pushOtpStore,
		};
	},
	data(): Object
	{
		const currentStep = this.resolveInitialStep();
		// A raw instance: reactivity would break the private fields of the state class.
		const confirmationState = markRaw(new PhoneConfirmationState());
		const snapshot = this.smsSendState;
		if (
			Type.isPlainObject(snapshot)
			&& ['sent', 'failed'].includes(snapshot.outcome)
			&& (Type.isNull(snapshot.resendAt) || (Type.isInteger(snapshot.resendAt) && snapshot.resendAt >= 0))
		)
		{
			if (snapshot.outcome === 'sent')
			{
				confirmationState.markSmsSent(snapshot.resendAt);
			}
			else
			{
				confirmationState.setSmsResendAt(snapshot.resendAt);
				confirmationState.markSmsSendFailed(Loc.getMessage('INTRANET_AUTH_OTP_SMS_SEND_ERROR'));
			}
		}

		return {
			isWaiting: false,
			errorMessage: this.errorMessageText,
			currentAuthStep: currentStep,
			pullClient: null,
			confirmationState,
			callRuntime: null,
			callAttempt: null,
			hasCallAttemptStarted: false,
			isCallChannelUnavailable: false,
			callErrorMessage: '',
			captchaSid: this.captchaCode,
			// The call scenario spends its own sid on every answer the server rejects, so the page keeps its one.
			callCaptchaSid: this.captchaCode,
			callCaptchaWord: '',
			isCallRetryWaiting: false,
			isCallExpired: false,
			isCallCaptchaVisible: false,
			isPhoneCallScreenBroken: false,
			isPhoneCallScreenLoading: false,
			messengerConfirmState: {
				attempt: null,
				failure: null,
				isRestored: currentStep === 'messengerConfirm',
				isSending: false,
			},
		};
	},
	computed: {
		currentComponent(): string
		{
			if (this.currentAuthStep === 'phoneCall' && this.isPhoneCallScreenBroken)
			{
				return 'PhoneCallUnavailable';
			}

			const components = {
				legacy: 'LegacyOtp',
				push: 'PushOtp',
				alternative: 'AlternativeMethods',
				sms: 'Sms',
				phoneCall: 'PhoneCall',
				email: 'Email',
				recoveryCodes: 'RecoveryCodes',
				recoverAccess: 'RecoverAccess',
				applicationOfflineCode: 'ApplicationOfflineCode',
				messengerConfirm: 'MessengerConfirm',
			};

			return components[this.currentAuthStep] || 'LegacyOtp';
		},
		currentErrorMessage(): string
		{
			return this.currentAuthStep === 'phoneCall' ? this.callErrorMessage : this.errorMessage;
		},
		// The call screen answers the captcha of its own scenario, every other step answers the page one.
		currentCaptchaCode(): string
		{
			return this.currentAuthStep === 'phoneCall' ? this.callCaptchaSid : this.captchaSid;
		},
		// A channel that has already reported itself unavailable is no longer offered as a way in.
		isCallChannelAvailable(): boolean
		{
			return this.canLoginByCall && !this.isCallChannelUnavailable;
		},
		isAlternativeMethodsAvailable(): boolean
		{
			return (
				this.canLoginBySms
				|| this.isCallChannelAvailable
				|| this.canLoginByEmail
				|| this.isRecoveryCodesEnabled
				|| this.canUseMessengerConfirm
			);
		},
		isMobileDevice(): boolean
		{
			return Browser.isMobile();
		},
		currentHelpButtonConfig(): ?Object
		{
			const helpButtonConfig = this.helpButtonConfigByStep?.[this.currentAuthStep];

			if (!helpButtonConfig)
			{
				return null;
			}

			if (helpButtonConfig.articleId)
			{
				return helpButtonConfig;
			}

			return null;
		},
		backToLoginUrl(): string
		{
			return this.accountChangeUrl || this.authLoginUrl;
		},
		isBackToLoginVisible(): boolean
		{
			return !this.notShowLinks && Type.isStringFilled(this.backToLoginUrl);
		},
	},
	watch: {
		currentAuthStep(step: string, previousStep: string): void
		{
			if (step === 'phoneCall')
			{
				this.pullClient?.stop();
			}
			else if (previousStep === 'phoneCall')
			{
				this.startPushOtpPull();
			}
		},
	},
	created()
	{
		configureOtpAnalytics({ userId: this.userId });
		this.initConfirmationCall();
		this.messengerConfirmRuntime = null;
		this.messengerConfirmStart = null;
		this.messengerConfirmOpenedFrom = null;
	},
	mounted()
	{
		if (this.pushOtpConfig)
		{
			const cooldownSeconds = this.pushOtpStore.getCooldownSeconds(this.pushOtpConfig);
			this.pushOtpStore.initCooldown(cooldownSeconds);
			this.initPushOtpSubscription();
		}
	},
	beforeUnmount()
	{
		this.pushOtpStore.stopCooldown();
		this.callRuntime?.release();
		this.messengerConfirmRuntime?.cancel();
	},
	methods: {
		resolveInitialStep(): string
		{
			const isMessengerConfirmRestored = this.currentStep === 'messengerConfirm';

			if (isMessengerConfirmRestored && this.canUseMessengerConfirm)
			{
				return 'messengerConfirm';
			}

			if (!this.pushOtpConfig)
			{
				return 'legacy';
			}

			return (this.currentStep && !isMessengerConfirmRestored) ? this.currentStep : 'push';
		},
		onSubmitForm()
		{
			this.isWaiting = true;

			if (this.currentAuthStep === 'sms')
			{
				this.callRuntime?.confirmBySms();
			}
		},
		onShowAlternatives()
		{
			const isLeavingMessengerConfirm = this.currentAuthStep === 'messengerConfirm';
			if (isLeavingMessengerConfirm)
			{
				this.messengerConfirmRuntime?.cancel();
			}

			this.showFactorOutsidePhoneChannel(this.pushOtpConfig ? 'alternative' : 'legacy');

			if (isLeavingMessengerConfirm)
			{
				this.returnFocusFromMessengerConfirm(this.currentAuthStep);
			}
		},
		onShowMessengerConfirm()
		{
			this.messengerConfirmOpenedFrom = this.currentAuthStep;
			Object.assign(this.messengerConfirmState, {
				attempt: null,
				failure: null,
				isRestored: false,
			});
			this.showFactorOutsidePhoneChannel('messengerConfirm');
			this.startMessengerConfirm();
			this.$nextTick(() => this.$refs.authComponent?.focusTitle?.());
		},
		returnFocusFromMessengerConfirm(targetStep: string): void
		{
			this.$nextTick(() => {
				const isFocusLost = !document.activeElement || document.activeElement === document.body;
				if (this.messengerConfirmOpenedFrom === targetStep || isFocusLost)
				{
					this.$refs.authComponent?.focusMessengerConfirmEntry?.();
				}
			});
		},
		onResendMessengerConfirm()
		{
			this.startMessengerConfirm();
		},
		async startMessengerConfirm(): Promise<void>
		{
			const start = this.getMessengerConfirmRuntime().start();
			this.messengerConfirmStart = start;
			this.messengerConfirmState.isSending = true;

			try
			{
				await start;
			}
			finally
			{
				if (this.messengerConfirmStart === start)
				{
					this.messengerConfirmState.isSending = false;
				}
			}
		},
		getMessengerConfirmRuntime(): MessengerConfirmRuntime
		{
			if (this.messengerConfirmRuntime === null)
			{
				this.messengerConfirmRuntime = new MessengerConfirmRuntime({
					events: {
						onAttempt: (attempt) => {
							this.messengerConfirmState.attempt = attempt;
							this.messengerConfirmState.failure = null;
						},
						onFailure: (status) => {
							this.messengerConfirmState.attempt = { ...this.messengerConfirmState.attempt, status };
						},
						onError: (error) => {
							this.messengerConfirmState.failure = error;
						},
						onConfirmed: (code) => this.completeMessengerConfirm(code),
					},
				});
			}

			return this.messengerConfirmRuntime;
		},
		completeMessengerConfirm(code: string): void
		{
			this.messengerConfirmState.attempt = { ...this.messengerConfirmState.attempt, status: 'confirmed' };
			this.messengerConfirmState.failure = null;

			if (this.currentAuthStep === 'messengerConfirm')
			{
				this.submitMessengerConfirmCode(code);

				return;
			}

			this.showFactorOutsidePhoneChannel('messengerConfirm');
			this.$nextTick(() => this.submitMessengerConfirmCode(code));
		},
		submitMessengerConfirmCode(code: string): void
		{
			const component = this.$refs.authComponent;
			const form = component?.$refs?.authForm;
			if (!form?.USER_OTP)
			{
				return;
			}

			form.USER_OTP.value = code;

			if (this.captchaCode && component?.showCaptcha)
			{
				component.showCaptcha();

				return;
			}

			form.submit();
		},
		/**
		 * The phone channel chosen from the factor list is a new decision of the user: an attempt that
		 * has ended no longer holds the call screen on its retry, so the screen asks for a new one.
		 */
		onShowSms()
		{
			if (!this.canLoginByCall)
			{
				this.currentAuthStep = 'sms';

				return;
			}

			this.requestPhoneCallScreen();
			if (this.callRuntime?.chooseCall() === false)
			{
				this.awaitNewCallAttempt();
			}

			this.currentAuthStep = 'phoneCall';
		},
		onRetryPhoneCallScreen()
		{
			this.requestPhoneCallScreen();
		},
		/**
		 * A failed load reaches the step as a state of its own with the ways out of the phone
		 * channel, instead of a text the user cannot act on.
		 */
		requestPhoneCallScreen(load: Function = loadPhoneCallScreen): Promise
		{
			if (this.isPhoneCallScreenLoading)
			{
				return Promise.resolve();
			}

			this.isPhoneCallScreenLoading = true;

			return load().then(
				() => {
					this.isPhoneCallScreenBroken = false;
				},
				() => {
					this.isPhoneCallScreenBroken = true;
				},
			).finally(() => {
				this.isPhoneCallScreenLoading = false;
			});
		},
		onSwitchToSms()
		{
			this.currentAuthStep = 'sms';
			this.callRuntime?.switchToSms();
		},
		/**
		 * The call screen asks the runtime for its attempt as soon as it is shown: a live attempt goes on
		 * with its number and countdown, an ended one keeps its retry, so the switch never pays for a call.
		 */
		onSwitchToCall()
		{
			this.requestPhoneCallScreen();
			this.currentAuthStep = 'phoneCall';
			this.callRuntime?.switchToCall();
		},
		onShowEmail()
		{
			this.showFactorOutsidePhoneChannel('email');
		},
		onShowRecoveryCodes()
		{
			this.showFactorOutsidePhoneChannel('recoveryCodes');
		},
		onShowRecoverAccess()
		{
			this.showFactorOutsidePhoneChannel('recoverAccess');
		},
		/**
		 * Every step outside the phone channel gives the call resources back, the screen of choice
		 * included: a return to the call screen resumes the same attempt instead of asking for a new
		 * service number. The captcha of the released attempt goes with it, so a later return to the
		 * call screen never shows a picture whose sid is already spent. The sms step is the only
		 * exception and keeps both the attempt and its captcha alive.
		 */
		showFactorOutsidePhoneChannel(step: string)
		{
			this.currentAuthStep = step;
			this.callCaptchaWord = '';
			this.isCallCaptchaVisible = false;
			this.callRuntime?.release();
		},
		onApplicationOfflineCode()
		{
			this.showFactorOutsidePhoneChannel('applicationOfflineCode');
		},
		onBackToPush()
		{
			this.showFactorOutsidePhoneChannel('push');
		},
		onBackToLegacy()
		{
			this.showFactorOutsidePhoneChannel('legacy');
		},
		onClearErrors()
		{
			this.errorMessage = '';
		},
		initConfirmationCall()
		{
			if (this.canLoginByCall === false || this.confirmationState === null)
			{
				return;
			}

			// A raw instance: reactivity would break the private fields of the runtime.
			this.callRuntime = markRaw(new ConfirmationCallRuntime({
				state: this.confirmationState,
				api: this.callApi,
				createCoordinator: this.createCallCoordinator,
				resolveCompletion: () => this.resolveCallCompletion(),
			}));

			this.callRuntime.setEvents({
				onAttempt: (attempt) => this.onCallAttempt(attempt),
				onFailure: (status) => this.onCallFailure(status),
				onRenewal: () => this.awaitNewCallAttempt(),
				onCompletionPending: () => this.onCallCompletionPending(),
				onCaptchaDemand: (captchaSid) => this.onCallCaptchaDemand(captchaSid),
				onConfirmed: () => this.finishLogin(),
			});
		},
		onRequestCall()
		{
			this.callRuntime?.ensureStarted();
		},
		onRetryCall(): Promise
		{
			if (this.callRuntime === null || this.isCallRetryWaiting)
			{
				return Promise.resolve();
			}

			this.isCallRetryWaiting = true;
			this.awaitNewCallAttempt();

			return this.callRuntime.start().finally(() => {
				this.isCallRetryWaiting = false;
			});
		},
		onCallAttempt(attempt)
		{
			this.callAttempt = attempt;
			this.hasCallAttemptStarted = true;
			this.callErrorMessage = '';
			this.isCallExpired = false;
		},
		/**
		 * The dead attempt leaves the screen at once: its number, its qr code and its countdown would
		 * otherwise stay usable while the new one is on its way.
		 */
		awaitNewCallAttempt()
		{
			this.callErrorMessage = '';
			this.isCallExpired = false;
			this.callAttempt = null;
		},
		/**
		 * While the runtime renews the expired window on its own, the screen waits for the new number
		 * instead of showing the expiry for a moment.
		 */
		onCallExpired()
		{
			if (this.callRuntime?.reachDeadline() === true)
			{
				this.awaitNewCallAttempt();

				return;
			}

			this.isCallExpired = true;
		},
		/**
		 * An expired attempt puts the call view into its own expired state, which offers the retry
		 * instead of a message. A channel that has never given a number out and has no sms beside it
		 * is marked unavailable, so the factor list stops offering the way the user has just left.
		 * The answer the server rejected has spent the call sid, so the next demand brings a fresh one.
		 */
		onCallFailure(status)
		{
			this.callCaptchaWord = '';
			this.callCaptchaSid = '';
			this.isCallCaptchaVisible = false;

			if (!this.hasCallAttemptStarted && !this.canLoginBySms)
			{
				this.isCallChannelUnavailable = true;
				this.currentAuthStep = this.isAlternativeMethodsAvailable ? 'alternative' : 'push';

				return;
			}

			if (status === CallStatus.Expired)
			{
				this.isCallExpired = true;

				return;
			}

			this.callErrorMessage = this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_ERROR');
		},
		/**
		 * A confirmed call finishes the login from the call screen, so the captcha it still needs is
		 * shown there even when the user has already moved to the sms channel.
		 */
		onCallCompletionPending()
		{
			this.isCallCaptchaVisible = true;
			this.currentAuthStep = 'phoneCall';
		},
		/**
		 * The rejected answer has spent the sid, while the call behind it stays confirmed: the fresh
		 * sid brings a new picture to the same call, so the login needs no second outgoing call.
		 */
		onCallCaptchaDemand(captchaSid)
		{
			this.callCaptchaSid = captchaSid;
			this.callCaptchaWord = '';
			this.callErrorMessage = '';
			this.isCallCaptchaVisible = true;
			this.currentAuthStep = 'phoneCall';
		},
		onCallCaptchaSubmit(captchaWord)
		{
			this.callCaptchaWord = captchaWord;
			this.isCallCaptchaVisible = false;
			this.callRuntime?.resumeCompletion();
		},
		/**
		 * The completion waits while a required captcha has no answer yet: the server rejects a login
		 * without it, and the client never receives the one time code to submit instead.
		 */
		resolveCallCompletion(): ?Object
		{
			if (this.callCaptchaSid !== '' && this.callCaptchaWord === '')
			{
				return null;
			}

			return {
				rememberDevice: this.rememberOtp && localStorage.getItem('OTP_REMEMBER_CHECKED') === 'Y',
				captchaWord: this.callCaptchaWord,
				captchaSid: this.callCaptchaSid,
			};
		},
		/**
		 * The server has already authorized the session, so the page only has to be reopened as the
		 * authorized one.
		 */
		finishLogin()
		{
			if (this.loginFinisher !== null)
			{
				this.loginFinisher();

				return;
			}

			if (this.authUrl === '')
			{
				location.reload();

				return;
			}

			location.assign(this.authUrl);
		},
		onHelpButtonClick()
		{
			const articleId = this.currentHelpButtonConfig?.articleId;
			const anchor = this.currentHelpButtonConfig?.anchor;

			if (!articleId)
			{
				return;
			}

			const query = anchor
				? `redirect=detail&code=${articleId}&anchor=${encodeURIComponent(anchor)}`
				: `redirect=detail&code=${articleId}`;

			BX.Helper.show(query);
		},
		initPushOtpSubscription()
		{
			if (!this.pushOtpConfig)
			{
				return;
			}

			this.pullClient = new PullClient();
			this.pullClient.subscribe({
				moduleId: 'security',
				command: 'pushOtpCode',
				callback: (params) => {
					this.handlePushOtpCode(params).catch((error) => {
						console.error('Push OTP handling failed', error);
					});
				},
			});

			this.startPushOtpPull();
		},
		/**
		 * The call screen keeps a pull connection of its own to another server, so the push factor
		 * gives its connection back while it is not the one the user is answering. The sms step is
		 * the exception: the call attempt stays alive there and can still confirm the login.
		 */
		startPushOtpPull()
		{
			if (this.pullClient === null)
			{
				return;
			}

			try
			{
				this.pullClient.start(this.pushOtpConfig.pullConfig);
			}
			catch (error)
			{
				console.error('Push OTP pull start failed', error);
			}
		},
		async handlePushOtpCode(params)
		{
			const code = params?.code;
			if (!code)
			{
				return;
			}

			this.currentAuthStep = 'push';
			await this.$nextTick();

			const pushComponent = this.$refs?.authComponent;
			const pushForm = pushComponent?.$refs?.authForm;
			this.applyOtpCode(code, pushComponent, pushForm);
		},
		applyOtpCode(code, componentRef, formRef)
		{
			if (!formRef || !formRef.USER_OTP)
			{
				return false;
			}

			const { USER_OTP: otpInput, OTP_SOURCE: existingOtpSourceInput } = formRef;
			otpInput.value = code;

			const otpSourceInput = existingOtpSourceInput ?? Dom.create('input', {
				attrs: {
					type: 'hidden',
					name: 'OTP_SOURCE',
				},
			});
			if (!existingOtpSourceInput)
			{
				Dom.append(otpSourceInput, formRef);
			}
			otpSourceInput.value = 'push';

			const hasCaptcha = Boolean(this.captchaSid);

			if (hasCaptcha && componentRef?.showCaptcha)
			{
				componentRef.showCaptcha();

				return true;
			}

			formRef.submit();

			return true;
		},
	},
	template: `
		<component
		 :is="currentComponent"
		 ref="authComponent"
		 :authUrl="authUrl"
		 :authOtpHelpLink="authOtpHelpLink"
		 :rememberOtp="rememberOtp"
		 :captchaCode="currentCaptchaCode"
		 :canLoginBySms="canLoginBySms"
		 :canLoginByCall="isCallChannelAvailable"
		 :canLoginByEmail="canLoginByEmail"
		 :confirmationState="confirmationState"
		 :isMobile="isMobileDevice"
		 :isRecoveryCodesEnabled="isRecoveryCodesEnabled"
		 :isDeviceConnectSkipped="isDeviceConnectSkipped"
		 :maskedUserAuthPhoneNumber="maskedUserAuthPhoneNumber"
		 :maskedUserAuthEmail="maskedUserAuthEmail"
		 :userDevice="userDevice"
		 :userData="userData"
		 :accountChangeUrl="accountChangeUrl"
		 :backButtonLabel="backButtonLabel"
		 :pushOtpConfig="pushOtpConfig"
		 :recoveryCodesHelpLink="recoveryCodesHelpLink"
		 :errorMessage="currentErrorMessage"
		 :showPushOtpFailureDetails="showPushOtpFailureDetails"
		 :callAttempt="callAttempt"
		 :isRetryWaiting="isCallRetryWaiting"
		 :isExpired="isCallExpired"
		 :isScreenRetryWaiting="isPhoneCallScreenLoading"
		 :isCaptchaVisible="isCallCaptchaVisible"
		 :isAlternativeMethodsAvailable="isAlternativeMethodsAvailable"
		 :canSendRequestRecoverAccess="canSendRequestRecoverAccess"
		 :canUseMessengerConfirm="canUseMessengerConfirm"
		 :messengerConfirmState="messengerConfirmState"
		 @form-submit="onSubmitForm"
		 @show-alternatives="onShowAlternatives"
		 @back-to-push="onBackToPush"
		 @back-to-legacy="onBackToLegacy"
		 @show-sms="onShowSms"
		 @switch-to-sms="onSwitchToSms"
		 @switch-to-call="onSwitchToCall"
		 @request-call="onRequestCall"
		 @retry-call="onRetryCall"
		 @call-expired="onCallExpired"
		 @retry-screen="onRetryPhoneCallScreen"
		 @submit-captcha="onCallCaptchaSubmit"
		 @show-email="onShowEmail"
		 @show-recovery-codes="onShowRecoveryCodes"
		 @show-recover-access="onShowRecoverAccess"
		 @application-offline-code="onApplicationOfflineCode"
		 @show-messenger-confirm="onShowMessengerConfirm"
		 @resend-messenger-confirm="onResendMessengerConfirm"
		 @clear-errors="onClearErrors"
		/>
		<Teleport to=".intranet-body__header-right" v-if="isBackToLoginVisible">
			<a
				class="intranet-text-btn intranet-text-btn--auth"
				:href="backToLoginUrl"
				rel="nofollow"
				data-testid="bx-intranet-2fa-back-to-login"
			>
				{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_LINK') }}
			</a>
		</Teleport>
		<Teleport to=".intranet-body__footer-right" v-if="currentHelpButtonConfig">
			<button
				type="button"
				class="intranet-help-widget intranet-page-base__help"
				data-testid="bx-intranet-2fa-help"
				@click="onHelpButtonClick"
			>
				<i class="ui-icon-set intranet-help-widget__icon"></i>
				<span class="intranet-help-widget__text">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_HELP') }}
				</span>
			</button>
		</Teleport>
	`,
};
