import { Text, Type } from 'main.core';
import { Headline } from 'ui.system.typography.vue';
import { getRemainingSecondsFromNow, resolveResendAt } from 'intranet.phone-confirmation';
import { VerificationCode } from './verification-code';
import { Ajax } from '../api/ajax';
import { Captcha } from './captcha';
import { sendOtpAnalytics } from '../analytics';
import { useOtpCaptchaFlow } from '../composables/use-otp-captcha-flow';

const pendingSmsRequests = new WeakMap();

// @vue/component
export const Sms = {
	components: {
		VerificationCode,
		Captcha,
		Headline,
	},
	props: {
		authUrl: {
			type: String,
			default: '',
		},
		captchaCode: {
			type: String,
			default: '',
		},
		maskedUserAuthPhoneNumber: {
			type: String,
			default: '',
		},
		errorMessage: {
			type: String,
			default: null,
		},
		confirmationState: {
			type: Object,
			default: null,
		},
		canLoginByCall: {
			type: Boolean,
			default: false,
		},
		smsSender: {
			type: Function,
			default: null,
		},
	},
	data(): Object
	{
		return {
			isWaiting: false,
			isSmsSending: false,
			isViewMounted: false,
			wasSmsSent: false,
			smsSendError: null,
			smsResendAt: null,
			code: '',
			isSmsBlockVisible: true,
			isCaptchaBlockVisible: false,
			countdown: null,
			countdownInterval: null,
		};
	},
	computed: {
		phoneMessage(): String
		{
			return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_SENDED', {
				'#NUMBER#': `<strong>${Text.encode(this.maskedUserAuthPhoneNumber)}</strong>`,
			});
		},
		isResendSmsAvailable(): boolean
		{
			return !this.isSmsSending && Type.isNumber(this.countdown) && this.countdown <= 0;
		},
		isCountdownVisible(): boolean
		{
			return (this.countdown && this.countdown > 0);
		},
		isCallSwitchAvailable(): boolean
		{
			return this.canLoginByCall && this.confirmationState?.isCompleted() !== true;
		},
	},
	mounted()
	{
		this.isViewMounted = true;
		const state = this.confirmationState;
		const pendingRequest = state === null ? null : pendingSmsRequests.get(state);

		if (pendingRequest?.phoneRevision === state?.getPhoneRevision())
		{
			this.sendSmsCode();
		}
		else if (state !== null && (state.wasSmsSent() || state.getSmsSendError() !== null))
		{
			this.wasSmsSent = state.wasSmsSent();
			this.smsSendError = state.getSmsSendError();
			this.restoreResendDeadline();
		}
		else
		{
			this.sendSmsCode();
		}

		this.sendAnalytics('sms_show');
	},
	beforeUnmount()
	{
		this.isViewMounted = false;
		clearInterval(this.countdownInterval);
	},
	methods: {
		...useOtpCaptchaFlow({
			mainBlockVisibleKey: 'isSmsBlockVisible',
		}),
		onSubmitForm(event)
		{
			this.handleFormSubmit(event);
		},
		async sendSmsCode()
		{
			const state = this.confirmationState;
			if (this.isSmsSending || state?.isCompleted())
			{
				return;
			}

			this.isSmsSending = true;
			this.wasSmsSent = false;
			this.smsSendError = null;
			const phoneRevision = state?.getPhoneRevision();
			let request = state === null ? null : pendingSmsRequests.get(state);

			if (!request || request.phoneRevision !== phoneRevision)
			{
				const sendSms = this.smsSender ?? (() => Ajax.sendAuthSms());
				request = { phoneRevision, promise: null };
				request.promise = Promise.resolve().then(sendSms).then(
					(response) => this.resolveSmsSend(state, phoneRevision, response, null),
					(response) => this.resolveSmsSend(state, phoneRevision, response, this.getSendError()),
				).finally(() => {
					if (state !== null && pendingSmsRequests.get(state) === request)
					{
						pendingSmsRequests.delete(state);
					}
				});

				if (state !== null)
				{
					pendingSmsRequests.set(state, request);
				}
			}

			const result = await request.promise;
			if (!this.isViewMounted)
			{
				return;
			}

			this.isSmsSending = false;
			if (result === null)
			{
				return;
			}

			this.wasSmsSent = result.error === null;
			this.smsSendError = result.error;
			this.smsResendAt = result.resendAt;
			this.restoreResendDeadline();
		},
		getSendError(): string
		{
			return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_SEND_ERROR');
		},
		resolveSmsSend(state: ?Object, phoneRevision: ?number, response: ?Object, error: ?string): ?Object
		{
			if (state !== null && (state.isCompleted() || state.getPhoneRevision() !== phoneRevision))
			{
				return null;
			}
			const preserveSent = error !== null
				&& Type.isArrayFilled(response?.errors)
				&& response.errors.every((responseError) => responseError?.code === 'SMS_TIMEOUT')
				&& state?.wasSmsSent()
			;

			const data = response?.data;
			const suppliedDeadline = state === null && !Type.isNumber(data?.smsResendAt) && Type.isNumber(data?.timeLeft)
				? Date.now() / 1000 + data.timeLeft
				: resolveResendAt(data?.smsResendAt, data?.timeLeft)
			;
			const resendAt = error === null
				? suppliedDeadline
				: suppliedDeadline ?? state?.getSmsResendAt() ?? this.smsResendAt
			;

			if (error === null)
			{
				state?.markSmsSent(resendAt);
			}
			else if (preserveSent)
			{
				state.setSmsResendAt(resendAt);
			}
			else
			{
				state?.setSmsResendAt(resendAt);
				state?.markSmsSendFailed(error);
			}

			return { error: preserveSent ? null : error, resendAt };
		},
		restoreResendDeadline()
		{
			const resendAt = this.confirmationState?.getSmsResendAt() ?? this.smsResendAt;
			this.countdown = Type.isNumber(resendAt) ? getRemainingSecondsFromNow(resendAt) : 0;
			this.startCountdownTimer();
		},
		async resendSendSmsCode()
		{
			this.sendAnalytics('sms_repeat_click');
			await this.sendSmsCode();
		},
		startCountdownTimer()
		{
			clearInterval(this.countdownInterval);

			if (this.countdown <= 0)
			{
				return;
			}

			this.countdownInterval = setInterval(() => {
				this.countdown--;
				if (this.countdown < 0)
				{
					clearInterval(this.countdownInterval);
				}
			}, 1000);
		},
		onCodeChange(code)
		{
			this.code = code;
		},
		onCodeComplete(code)
		{
			this.code = code;
			this.handleCodeComplete(code);
		},
		showAlternativeMethods()
		{
			this.$emit('clear-errors');
			this.$emit('show-alternatives');
		},
		switchToCall()
		{
			this.$emit('switch-to-call');
		},
		sendAnalytics(event)
		{
			sendOtpAnalytics({
				event,
			});
		},
	},
	template: `
		<form
			ref="authForm"
			name="form_auth"
			method="post"
			target="_top"
			data-testid="bx-intranet-2fa-sms"
			:action="authUrl"
		>
			<input type="hidden" name="AUTH_FORM" value="Y"/>
			<input type="hidden" name="TYPE" value="OTP"/>
			<input type="hidden" name="OTP_AUTHENTICATION_METHOD" value="sms"/>
			<input type="hidden" name="USER_OTP" :value="code"/>
			<input type="hidden" name="CURRENT_STEP" value="sms"/>
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')"/>

			<div v-show="isSmsBlockVisible">
				<div
					class="intranet-back-button"
					data-testid="bx-intranet-2fa-sms-back"
					@click="showAlternativeMethods"
				>
					<i class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
				</div>
				<div class="intranet-island-otp-push-sms__wrapper">
					<Headline size='lg' class="intranet-form-title --padding">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONFIRM_LOGIN') }}
					</Headline>
					<span
						:class="{ 'intranet-island-otp-push-sms__description': wasSmsSent }"
						role="status"
						aria-live="polite"
						aria-atomic="true"
					>
						<div v-if="wasSmsSent" data-testid="intranet-2fa-sms-sent" v-html="phoneMessage"></div>
					</span>
					<div
						v-if="smsSendError !== null"
						class="intranet-otp-error-block"
						role="alert"
						data-testid="intranet-2fa-sms-send-error"
					>{{ smsSendError }}</div>
					<VerificationCode
						data-testid="bx-intranet-2fa-sms-code"
						:code="code"
						:isPhoneCode=true
						:error="errorMessage"
						@code-change="onCodeChange"
						@code-complete="onCodeComplete"
					></VerificationCode>
	
					<div class="intranet-island-otp-push-sms__resend">
						<span
							v-if="isResendSmsAvailable"
							class="intranet-island-otp-push__link"
							data-testid="bx-intranet-2fa-sms-resend"
							@click="resendSendSmsCode"
						>
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_RESEND') }}
						</span>
						<span
							v-if="isCountdownVisible"
							class="intranet-island-otp-push-sms__countdown"
							data-testid="bx-intranet-2fa-sms-countdown"
						>
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_COUNTDOWN', {'#SEC#': this.countdown}) }}
						</span>
					</div>
	
					<button
						class="intranet-text-btn intranet-text-btn__reg ui-btn ui-btn-lg ui-btn-success --wide"
						type="submit"
						data-testid="bx-intranet-2fa-sms-submit"
						@click="onSubmitForm($event)"
					>
							<span class="intranet-text-btn__content-wrapper">
								{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONTINUE_BUTTON') }}
							</span>
						<span class="intranet-text-btn__spinner" v-show="isWaiting"></span>
					</button>

					<span
						v-if="isCallSwitchAvailable"
						role="button"
						tabindex="0"
						class="intranet-island-otp-push__link"
						data-testid="bx-intranet-2fa-sms-call"
						@click="switchToCall"
						@keydown.enter="switchToCall"
						@keydown.space.prevent="switchToCall"
					>
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_CALL') }}
					</span>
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
