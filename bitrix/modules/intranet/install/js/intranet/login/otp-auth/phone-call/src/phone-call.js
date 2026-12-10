import { Dom, Type } from 'main.core';
import 'main.qrcode';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { TextSm } from 'ui.system.typography.vue';
import { PhoneFormatter } from 'ui.type';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { Captcha, OtpCallAnalyticsEvent, sendOtpAnalytics } from 'intranet.login.otp-auth';
import { buildCallLink, formatRemainingTime, getRemainingSecondsFromNow } from 'intranet.phone-confirmation';

import './style.css';

export const PhoneCallStatus = Object.freeze({
	Starting: 'starting',
	Waiting: 'waiting',
	Expired: 'expired',
	Error: 'error',
});

// The generator names its own image, so the accessible name of the labelled container stays the only one.
export const hideGeneratedQrCode = (element: HTMLElement): void => {
	for (const node of element.children)
	{
		node.setAttribute('aria-hidden', 'true');
	}
};

export const QR_CODE_SIZE = 162;

export const renderCallQrCode = (element: HTMLElement, callLink: string, size: number = QR_CODE_SIZE): void => {
	Dom.clean(element);

	// eslint-disable-next-line no-undef
	new QRCode(element, {
		text: callLink,
		width: size,
		height: size,
		colorDark: '#000000',
		colorLight: '#ffffff',
		// eslint-disable-next-line no-undef
		correctLevel: QRCode.CorrectLevel.H,
	});
};

// @vue/component
export const PhoneCall = {
	name: 'IntranetLoginOtpAuthPhoneCall',
	components: {
		Alert,
		BIcon,
		Captcha,
		TextSm,
		UiButton,
	},
	props: {
		callAttempt: {
			type: Object,
			default: null,
		},
		errorMessage: {
			type: String,
			default: '',
		},
		isRetryWaiting: {
			type: Boolean,
			default: false,
		},
		isMobile: {
			type: Boolean,
			default: false,
		},
		canLoginBySms: {
			type: Boolean,
			default: false,
		},
		isDeviceConnectSkipped: {
			type: Boolean,
			default: false,
		},
		captchaCode: {
			type: String,
			default: '',
		},
		isCaptchaVisible: {
			type: Boolean,
			default: false,
		},
		isExpired: {
			type: Boolean,
			default: false,
		},
		qrRenderer: {
			type: Function,
			default: null,
		},
	},
	emits: [
		'request-call',
		'retry-call',
		'call-expired',
		'submit-captcha',
		'switch-to-sms',
		'show-alternatives',
		'back-to-push',
	],
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			Outline,
		};
	},
	data(): Object
	{
		return {
			remainingSeconds: 0,
			hasDeadlinePassed: false,
			timerInterval: null,
		};
	},
	computed: {
		hasCallAttempt(): boolean
		{
			return Boolean(this.providerPhoneNumber);
		},
		providerPhoneNumber(): string
		{
			return this.callAttempt?.providerPhoneNumber ?? '';
		},
		// The dial link and the QR code keep E.164, only the visible number follows the national mask.
		formattedPhoneNumber(): string
		{
			try
			{
				const formattedPhoneNumber = PhoneFormatter.formatValue(this.providerPhoneNumber);

				return Type.isStringFilled(formattedPhoneNumber) ? formattedPhoneNumber : this.providerPhoneNumber;
			}
			catch
			{
				return this.providerPhoneNumber;
			}
		},
		callLink(): string
		{
			return buildCallLink(this.providerPhoneNumber);
		},
		status(): string
		{
			if (this.errorMessage)
			{
				return PhoneCallStatus.Error;
			}

			// An expiry the runtime has not renewed may reach a screen already waiting for a new number.
			if (this.isExpired)
			{
				return PhoneCallStatus.Expired;
			}

			if (!this.hasCallAttempt)
			{
				return PhoneCallStatus.Starting;
			}

			return this.hasDeadlinePassed ? PhoneCallStatus.Expired : PhoneCallStatus.Waiting;
		},
		isWaiting(): boolean
		{
			return this.status === PhoneCallStatus.Waiting;
		},
		isCallExpired(): boolean
		{
			return this.status === PhoneCallStatus.Expired;
		},
		// An expired attempt keeps its number in place, dimmed, while the retry asks for a new one.
		isAttemptInactive(): boolean
		{
			return this.isCallExpired && this.hasCallAttempt;
		},
		isAttemptVisible(): boolean
		{
			return this.isWaiting || this.isAttemptInactive;
		},
		isRetryAvailable(): boolean
		{
			return this.isCallExpired || this.status === PhoneCallStatus.Error;
		},
		isQrCodeVisible(): boolean
		{
			return !this.isMobile && this.isAttemptVisible;
		},
		description(): string
		{
			if (this.status === PhoneCallStatus.Starting)
			{
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DESCRIPTION_PENDING');
			}

			if (!this.isAttemptVisible)
			{
				return '';
			}

			return this.isMobile
				? this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DESCRIPTION_MOBILE')
				: this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DESCRIPTION_DESKTOP');
		},
		qrCodeLabel(): string
		{
			return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_QR_LABEL', {
				'#PHONE_NUMBER#': this.providerPhoneNumber,
			});
		},
		timerText(): string
		{
			return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_TIMER', {
				'#TIME#': formatRemainingTime(this.remainingSeconds),
			});
		},
		statusText(): string
		{
			const messageByStatus = {
				[PhoneCallStatus.Starting]: 'INTRANET_AUTH_OTP_CALL_STATUS_STARTING',
				[PhoneCallStatus.Expired]: 'INTRANET_AUTH_OTP_CALL_STATUS_EXPIRED',
			};

			const messageId = messageByStatus[this.status];

			return messageId ? this.$Bitrix.Loc.getMessage(messageId) : '';
		},
		statusClassName(): Object
		{
			return {
				'intranet-otp-phone-call__status-text': true,
				'--alert': this.isCallExpired,
			};
		},
	},
	watch: {
		callAttempt: {
			handler(): void
			{
				this.restartAttempt();
			},
			immediate: true,
		},
		isCaptchaVisible(isVisible: boolean): void
		{
			if (!isVisible)
			{
				this.resumeTimer();

				return;
			}

			this.freezeForCaptcha();
		},
	},
	mounted(): void
	{
		if (this.isCaptchaVisible)
		{
			this.freezeForCaptcha();
		}

		this.showQrCode();
		this.$emit('request-call');
		sendOtpAnalytics({ event: OtpCallAnalyticsEvent.Show });
	},
	updated(): void
	{
		this.showQrCode();
	},
	beforeUnmount(): void
	{
		this.stopTimer();
	},
	methods: {
		restartAttempt(): void
		{
			this.hasDeadlinePassed = false;
			this.stopTimer();

			if (!this.hasCallAttempt)
			{
				this.remainingSeconds = 0;

				return;
			}

			this.tickTimer();

			if (!this.hasDeadlinePassed)
			{
				this.timerInterval = setInterval(() => this.tickTimer(), 1000);
			}
		},
		// The call behind the captcha is already confirmed: its deadline has nothing left to reach.
		freezeForCaptcha(): void
		{
			this.stopTimer();

			LiveAnnouncer.announce(
				this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_CAPTCHA_ANNOUNCE'),
				'assertive',
			);
			this.$nextTick(() => this.focusCaptcha());
		},
		// The captcha froze the countdown, so the deadline could have passed while the user was reading it.
		resumeTimer(): void
		{
			if (this.hasDeadlinePassed || this.timerInterval !== null)
			{
				return;
			}

			this.restartAttempt();
		},
		tickTimer(): void
		{
			this.remainingSeconds = getRemainingSecondsFromNow(this.callAttempt.expiresAt);

			if (this.remainingSeconds <= 0)
			{
				this.expire();
			}
		},
		expire(): void
		{
			this.stopTimer();
			this.hasDeadlinePassed = true;
			this.$emit('call-expired');
		},
		stopTimer(): void
		{
			if (this.timerInterval !== null)
			{
				clearInterval(this.timerInterval);
				this.timerInterval = null;
			}
		},
		showQrCode(): void
		{
			const qrCodeNode = this.$refs.qrCode;

			if (!qrCodeNode || qrCodeNode.dataset.callLink === this.callLink)
			{
				return;
			}

			qrCodeNode.dataset.callLink = this.callLink;
			(this.qrRenderer ?? renderCallQrCode)(qrCodeNode, this.callLink, QR_CODE_SIZE);
			hideGeneratedQrCode(qrCodeNode);
		},
		focusCaptcha(): void
		{
			const form = this.$refs.captchaForm;

			if (!form)
			{
				return;
			}

			const field = form.captcha_word;

			if (field)
			{
				field.focus();

				return;
			}

			form.setAttribute('tabindex', '-1');
			form.focus();
		},
		retryCall(): void
		{
			if (this.isRetryWaiting)
			{
				return;
			}

			this.$emit('retry-call');
		},
		submitCaptcha(): void
		{
			this.$emit('submit-captcha', this.$refs.captchaForm?.captcha_word?.value ?? '');
		},
		switchToSms(): void
		{
			this.$emit('switch-to-sms');
		},
		// Without a connected device the push screen offers nothing, so the way back leads to the factor list.
		goBack(): void
		{
			this.$emit(this.isDeviceConnectSkipped ? 'show-alternatives' : 'back-to-push');
		},
	},
	template: `
		<div class="intranet-otp-phone-call" data-testid="bx-intranet-2fa-phone-call">
			<button
				type="button"
				class="intranet-otp-phone-call__back"
				data-testid="bx-intranet-2fa-phone-call-back"
				:aria-label="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_BACK')"
				@click="goBack"
			>
				<BIcon :name="Outline.ARROW_LEFT_L" :size="28"/>
			</button>

			<form
				v-if="isCaptchaVisible"
				ref="captchaForm"
				data-testid="bx-intranet-2fa-phone-call-captcha"
				@submit.prevent="submitCaptcha"
			>
				<Captcha :captchaCode="captchaCode"/>
			</form>

			<template v-else>
				<h2 class="intranet-otp-phone-call__title" data-testid="bx-intranet-2fa-phone-call-title">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_TITLE') }}
				</h2>

				<div v-if="description" class="intranet-otp-phone-call__content">
					<div class="intranet-otp-phone-call__instruction">
						<p
							class="intranet-otp-phone-call__description"
							:class="{ '--inactive': isAttemptInactive }"
							data-testid="bx-intranet-2fa-phone-call-description"
						>
							{{ description }}
						</p>

						<div
							v-if="isQrCodeVisible"
							ref="qrCode"
							role="img"
							class="intranet-otp-phone-call__qr"
							:class="{ '--inactive': isAttemptInactive }"
							data-testid="bx-intranet-2fa-phone-call-qr"
							:aria-label="qrCodeLabel"
							:aria-hidden="isAttemptInactive ? 'true' : null"
						></div>
					</div>

					<div
						v-if="isAttemptVisible"
						class="intranet-otp-phone-call__number-block"
						:class="{ '--inactive': isAttemptInactive }"
					>
						<p
							v-if="!isMobile"
							class="intranet-otp-phone-call__dial-manually"
							data-testid="bx-intranet-2fa-phone-call-dial-manually"
						>
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DIAL_MANUALLY') }}
						</p>
						<a
							class="intranet-otp-phone-call__number"
							data-testid="bx-intranet-2fa-phone-call-number"
							:href="isWaiting ? callLink : null"
						>{{ formattedPhoneNumber }}</a>
					</div>
				</div>
			</template>

			<div class="intranet-otp-phone-call__footer">
				<template v-if="!isCaptchaVisible">
					<div
						v-if="isWaiting"
						role="timer"
						class="intranet-otp-phone-call__timer"
						data-testid="bx-intranet-2fa-phone-call-timer"
					>
						<TextSm align="center">{{ timerText }}</TextSm>
					</div>

					<div
						role="status"
						aria-live="polite"
						class="intranet-otp-phone-call__status"
						data-testid="bx-intranet-2fa-phone-call-status"
					>
						<TextSm v-if="statusText" align="center" :className="statusClassName">{{ statusText }}</TextSm>
					</div>

					<div
						v-if="errorMessage"
						role="alert"
						class="intranet-otp-phone-call__error"
						data-testid="bx-intranet-2fa-phone-call-error"
					>
						<Alert :design="AlertDesign.tintedAlert">{{ errorMessage }}</Alert>
					</div>

					<div
						v-if="isMobile && isWaiting"
						class="intranet-otp-phone-call__action"
						data-testid="bx-intranet-2fa-phone-call-dial"
					>
						<UiButton
							:text="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_BUTTON')"
							:link="callLink"
							:leftIcon="Outline.PHONE_UP"
							:size="ButtonSize.LARGE"
							:style="AirButtonStyle.FILLED"
							wide
						/>
					</div>

					<div
						v-if="isRetryAvailable"
						class="intranet-otp-phone-call__action"
						data-testid="bx-intranet-2fa-phone-call-retry"
					>
						<button
							type="button"
							class="intranet-island-otp-push__link intranet-otp-phone-call__retry"
							:disabled="isRetryWaiting"
							:aria-busy="isRetryWaiting ? 'true' : null"
							@click="retryCall"
						>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_RETRY') }}</button>
					</div>
				</template>

				<button
					v-if="canLoginBySms"
					type="button"
					class="intranet-otp-phone-call__link"
					data-testid="bx-intranet-2fa-phone-call-sms"
					@click="switchToSms"
				>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_SMS') }}</button>
			</div>
		</div>
	`,
};
