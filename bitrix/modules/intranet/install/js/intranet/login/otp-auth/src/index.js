import { BitrixVue } from 'ui.vue3';
import { Type } from 'main.core';
import { createPinia } from 'ui.vue3.pinia';
import { Main } from './app';
import './style.css';

// Shared with the lazily loaded call screen, which must reuse this very analytics instance.
export { Captcha } from './components/captcha';
export { OtpCallAnalyticsEvent, sendOtpAnalytics } from './analytics';

export type SystemAuthOtpParamsType = {
	containerNode: HTMLElement,
	pushOtpConfig?: Object,
	authUrl: string,
	authOtpHelpLink?: string,
	helpButtonConfigByStep?: {[step: string]: {articleId?: number, anchor?: string}},
	authLoginUrl?: string,
	backButtonLabel?: string,
	rememberOtp?: boolean,
	captchaCode?: string,
	notShowLinks?: boolean,
	canLoginBySms?: boolean,
	canLoginByEmail?: boolean,
	canLoginByCall?: boolean,
	isRecoveryCodesEnabled?: boolean,
	isDeviceConnectSkipped?: boolean,
	maskedUserAuthPhoneNumber?: string,
	maskedUserAuthEmail?: string,
	userDevice?: Object,
	userData?: Object,
	currentStep?: string,
	smsSendState?: {outcome: 'sent' | 'failed', resendAt: number | null} | null,
	showPushOtpFailureDetails?: boolean,
	canUseMessengerConfirm?: boolean,
	accountChangeUrl?: string,
	recoveryCodesHelpLink: string,
	errorMessage?: HTMLElement,
	canSendRequestRecoverAccess?: boolean,
	userId?: number,
}

export class OtpAuth
{
	static #rootNode: HTMLElement;
	static #application;

	static init(params: SystemAuthOtpParamsType): void
	{
		this.#rootNode = params.containerNode;

		if (!Type.isDomNode(this.#rootNode))
		{
			return;
		}

		this.#application = BitrixVue.createApp(Main, {
			rootNode: this.#rootNode,
			pushOtpConfig: params.pushOtpConfig,
			authUrl: params.authUrl,
			authOtpHelpLink: params.authOtpHelpLink,
			helpButtonConfigByStep: params.helpButtonConfigByStep,
			authLoginUrl: params.authLoginUrl,
			backButtonLabel: params.backButtonLabel,
			rememberOtp: params.rememberOtp,
			captchaCode: params.captchaCode,
			notShowLinks: params.notShowLinks,
			canLoginBySms: params.canLoginBySms,
			canLoginByEmail: params.canLoginByEmail,
			canLoginByCall: params.canLoginByCall,
			isRecoveryCodesEnabled: params.isRecoveryCodesEnabled,
			isDeviceConnectSkipped: params.isDeviceConnectSkipped,
			maskedUserAuthPhoneNumber: params.maskedUserAuthPhoneNumber,
			maskedUserAuthEmail: params.maskedUserAuthEmail,
			recoveryCodesHelpLink: params.recoveryCodesHelpLink,
			userDevice: params.userDevice,
			userData: params.userData,
			accountChangeUrl: params.accountChangeUrl,
			currentStep: params.currentStep,
			smsSendState: params.smsSendState,
			showPushOtpFailureDetails: params.showPushOtpFailureDetails,
			canUseMessengerConfirm: params.canUseMessengerConfirm,
			errorMessageText: params.errorMessage,
			canSendRequestRecoverAccess: params.canSendRequestRecoverAccess,
			userId: params.userId,
		});

		const pinia = createPinia();
		this.#application.use(pinia);
		this.#application.mount(this.#rootNode);
	}
}
