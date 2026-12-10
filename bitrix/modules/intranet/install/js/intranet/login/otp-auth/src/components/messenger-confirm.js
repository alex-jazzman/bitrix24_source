import { Loader } from 'main.loader';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Headline, TextMd, TextSm } from 'ui.system.typography.vue';

import { Captcha } from './captcha';
import { useOtpCaptchaFlow } from '../composables/use-otp-captcha-flow';

export type MessengerConfirmAttempt = {
	status: 'pending' | 'confirmed' | 'declined' | 'expired' | 'cancelled',
	expiresAt: number,
	resendAvailableAt?: number,
};

export type MessengerConfirmFailure = {
	code: 'rate_limited' | 'unavailable' | 'forbidden' | 'not_found' | 'delivery_failed' | 'unknown',
	message?: ?string,
	resendAvailableAt?: ?number,
	isAttemptKept?: boolean,
};

export type MessengerConfirmState = {
	attempt: ?MessengerConfirmAttempt,
	failure: ?MessengerConfirmFailure,
	isRestored: boolean,
	isSending: boolean,
};

const Screen = Object.freeze({
	Starting: 'starting',
	Waiting: 'waiting',
	Confirmed: 'confirmed',
	Declined: 'declined',
	Expired: 'expired',
	Restored: 'restored',
	RateLimited: 'rateLimited',
	Unavailable: 'unavailable',
	DeliveryFailed: 'deliveryFailed',
	Failed: 'failed',
});

const screenByFailureCode = Object.freeze({
	rate_limited: Screen.RateLimited,
	unavailable: Screen.Unavailable,
	delivery_failed: Screen.DeliveryFailed,
	not_found: Screen.Expired,
	forbidden: Screen.Expired,
	unknown: Screen.Failed,
});

const failureCodesShownOverAttempt = new Set([
	'rate_limited',
	'unavailable',
	'delivery_failed',
	'unknown',
]);

const screenByAttemptStatus = Object.freeze({
	confirmed: Screen.Confirmed,
	declined: Screen.Declined,
	expired: Screen.Expired,
	cancelled: Screen.Expired,
});

const statusMessageByScreen = Object.freeze({
	[Screen.Starting]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_STARTING',
	[Screen.Waiting]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_WAITING',
	[Screen.Confirmed]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_CONFIRMED',
	[Screen.Declined]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_DECLINED',
	[Screen.Expired]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_EXPIRED',
	[Screen.Restored]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_RESTORED',
});

const resendableScreens = new Set([
	Screen.Waiting,
	Screen.Declined,
	Screen.Expired,
	Screen.Restored,
	Screen.RateLimited,
	Screen.DeliveryFailed,
	Screen.Failed,
]);

const getCurrentUnixSeconds = (): number => Math.floor(Date.now() / 1000);

const formatRemainingTime = (seconds: number): string => {
	const minutes = Math.floor(seconds / 60);
	const restSeconds = String(seconds % 60).padStart(2, '0');

	return `${minutes}:${restSeconds}`;
};

// @vue/component
export const MessengerConfirm = {
	name: 'IntranetLoginOtpAuthMessengerConfirm',
	components: {
		Alert,
		BIcon,
		Captcha,
		Headline,
		TextMd,
		TextSm,
	},
	props: {
		errorMessage: {
			type: String,
			default: '',
		},
		authUrl: {
			type: String,
			default: '',
		},
		captchaCode: {
			type: String,
			default: '',
		},
		messengerConfirmState: {
			/** @type MessengerConfirmState */
			type: Object,
			required: true,
		},
		pushOtpConfig: {
			type: Object,
			default: null,
		},
	},
	emits: ['resend-messenger-confirm', 'show-alternatives'],
	setup(): Object
	{
		return {
			AlertDesign,
			Outline,
			Screen,
		};
	},
	data(): Object
	{
		return {
			nowSeconds: getCurrentUnixSeconds(),
			isMainBlockVisible: true,
			isCaptchaBlockVisible: false,
		};
	},
	computed: {
		attempt(): ?MessengerConfirmAttempt
		{
			return this.messengerConfirmState.attempt ?? null;
		},
		failure(): ?MessengerConfirmFailure
		{
			return this.messengerConfirmState.failure ?? null;
		},
		isFailureOverAttempt(): boolean
		{
			return Boolean(this.failure?.isAttemptKept) && failureCodesShownOverAttempt.has(this.failure.code);
		},
		screen(): string
		{
			if (this.failure && !this.isFailureOverAttempt)
			{
				return screenByFailureCode[this.failure.code] ?? Screen.Expired;
			}

			if (!this.attempt)
			{
				return this.messengerConfirmState.isRestored ? Screen.Restored : Screen.Starting;
			}

			if (this.attempt.status === 'pending')
			{
				return this.nowSeconds < this.attempt.expiresAt ? Screen.Waiting : Screen.Expired;
			}

			return screenByAttemptStatus[this.attempt.status] ?? Screen.Expired;
		},
		isPending(): boolean
		{
			return this.screen === Screen.Starting || this.screen === Screen.Waiting;
		},
		resendAvailableAt(): number
		{
			return this.failure?.resendAvailableAt ?? this.attempt?.resendAvailableAt ?? 0;
		},
		isResendVisible(): boolean
		{
			return resendableScreens.has(this.screen) && this.nowSeconds >= this.resendAvailableAt;
		},
		timerMessage(): string
		{
			if (this.screen === Screen.Waiting)
			{
				return this.formatTimer('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_TIMER', this.attempt.expiresAt);
			}

			return '';
		},
		resendTimerMessage(): string
		{
			if (this.screen === Screen.Waiting || !resendableScreens.has(this.screen) || this.isResendVisible)
			{
				return '';
			}

			return this.formatTimer('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_RESEND_TIMER', this.resendAvailableAt);
		},
		statusMessage(): string
		{
			const messageId = statusMessageByScreen[this.screen];

			return messageId ? this.$Bitrix.Loc.getMessage(messageId) : '';
		},
		resendAnnouncement(): string
		{
			if (this.screen === Screen.Waiting || !this.isResendVisible)
			{
				return '';
			}

			return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_RESEND');
		},
		failureMessage(): string
		{
			if (!this.failure || (this.isFailureOverAttempt && this.screen !== Screen.Waiting))
			{
				return '';
			}

			if (this.failure.code === 'unavailable')
			{
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_UNAVAILABLE');
			}

			if (this.failure.code === 'unknown')
			{
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_ERROR');
			}

			if (this.failure.code === 'rate_limited' || this.failure.code === 'delivery_failed')
			{
				return this.failure.message ?? '';
			}

			return '';
		},
		addressMessage(): string
		{
			return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_ADDRESS', {
				'#ADDRESS#': window.location.host,
			});
		},
		backButtonLabel(): string
		{
			return this.$Bitrix.Loc.getMessage(
				this.pushOtpConfig
					? 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_BACK'
					: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_BACK_TO_CODE',
			);
		},
	},
	created(): void
	{
		this.clockIntervalId = setInterval(() => {
			this.nowSeconds = getCurrentUnixSeconds();
		}, 1000);
	},
	mounted(): void
	{
		this.loader = new Loader({
			target: this.$refs.loader,
			size: 48,
			mode: 'inline',
		});
		this.loader.show();
	},
	beforeUnmount(): void
	{
		clearInterval(this.clockIntervalId);
		this.loader.destroy();
	},
	methods: {
		...useOtpCaptchaFlow(),
		formatTimer(messageId: string, deadline: number): string
		{
			const remainingSeconds = Math.max(0, deadline - this.nowSeconds);

			return this.$Bitrix.Loc.getMessage(messageId, {
				'#TIME#': formatRemainingTime(remainingSeconds),
			});
		},
		resend(): void
		{
			if (this.$refs.resendBlock?.contains(document.activeElement))
			{
				this.focusTitle();
			}

			this.$emit('resend-messenger-confirm');
		},
		showAlternatives(): void
		{
			this.$emit('show-alternatives');
		},
		focusTitle(): void
		{
			this.$refs.title.$el.focus();
		},
	},
	template: `
		<form
			ref="authForm"
			name="form_auth"
			method="post"
			target="_top"
			:action="authUrl"
		>
			<input type="hidden" name="AUTH_FORM" value="Y"/>
			<input type="hidden" name="TYPE" value="OTP"/>
			<input type="hidden" name="USER_OTP"/>
			<input type="hidden" name="CURRENT_STEP" value="messengerConfirm"/>
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')"/>

			<div
				v-show="isMainBlockVisible"
				class="intranet-otp-messenger-confirm"
				data-testid="bx-intranet-2fa-messenger-confirm"
			>
				<button
					v-if="screen !== Screen.Confirmed"
					type="button"
					class="intranet-otp-messenger-confirm__back"
					data-testid="bx-intranet-2fa-messenger-confirm-back"
					:aria-label="backButtonLabel"
					@click="showAlternatives"
				>
					<BIcon :name="Outline.ARROW_LEFT_L" :size="28"/>
				</button>

				<Headline
					ref="title"
					size="lg"
					tag="h2"
					align="center"
					className="intranet-otp-messenger-confirm__title"
					tabindex="-1"
					data-testid="bx-intranet-2fa-messenger-confirm-title"
				>
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_TITLE') }}
				</Headline>

				<TextSm
					tag="p"
					align="center"
					className="intranet-otp-messenger-confirm__secondary"
					data-testid="bx-intranet-2fa-messenger-confirm-address"
				>
					{{ addressMessage }}
				</TextSm>

				<div
					v-show="isPending"
					ref="loader"
					class="intranet-otp-messenger-confirm__loader"
					aria-hidden="true"
					data-testid="bx-intranet-2fa-messenger-confirm-loader"
				></div>

				<div
					role="status"
					aria-live="polite"
					class="intranet-otp-messenger-confirm__status"
					data-testid="bx-intranet-2fa-messenger-confirm-status"
				>
					<TextMd align="center">{{ statusMessage }}</TextMd>
					<div
						v-if="resendAnnouncement"
						class="intranet-otp-messenger-confirm__announcement"
						data-testid="bx-intranet-2fa-messenger-confirm-resend-announcement"
					>
						{{ resendAnnouncement }}
					</div>
				</div>

				<div
					v-if="timerMessage"
					role="timer"
					class="intranet-otp-messenger-confirm__secondary"
					data-testid="bx-intranet-2fa-messenger-confirm-timer"
				>
					<TextSm align="center">{{ timerMessage }}</TextSm>
				</div>

				<TextSm
					v-if="isPending"
					tag="p"
					align="center"
					className="intranet-otp-messenger-confirm__secondary"
					data-testid="bx-intranet-2fa-messenger-confirm-hint"
				>
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_HINT') }}
				</TextSm>

				<div
					v-if="errorMessage"
					role="alert"
					class="intranet-otp-messenger-confirm__block"
					data-testid="bx-intranet-2fa-messenger-confirm-auth-error"
				>
					<Alert :design="AlertDesign.tintedAlert"><span v-html="errorMessage"></span></Alert>
				</div>

				<div
					v-if="failureMessage"
					role="alert"
					class="intranet-otp-messenger-confirm__block"
					data-testid="bx-intranet-2fa-messenger-confirm-error"
				>
					<Alert :design="AlertDesign.tintedAlert">{{ failureMessage }}</Alert>
				</div>

				<div
					v-if="isResendVisible || resendTimerMessage"
					ref="resendBlock"
					class="intranet-otp-messenger-confirm__resend"
				>
					<button
						v-if="isResendVisible"
						type="button"
						class="intranet-island-otp-push__link intranet-otp-messenger-confirm__resend-link"
						data-testid="bx-intranet-2fa-messenger-confirm-resend"
						:disabled="messengerConfirmState.isSending"
						@click="resend"
					>
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_RESEND') }}
					</button>
					<div
						v-else
						role="timer"
						class="intranet-otp-messenger-confirm__secondary"
						data-testid="bx-intranet-2fa-messenger-confirm-timer"
					>
						<TextSm align="center">{{ resendTimerMessage }}</TextSm>
					</div>
				</div>
			</div>

			<template v-if="captchaCode">
				<captcha
					v-show="isCaptchaBlockVisible"
					:captchaCode="captchaCode"
				></captcha>
			</template>
		</form>
	`,
};
