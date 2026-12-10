import { Type } from 'main.core';
import { Headline } from 'ui.system.typography.vue';
import { getRemainingSecondsFromNow, resolveResendAt } from 'intranet.phone-confirmation';
import { VerificationCode } from './verification-code';
import { Ajax } from '../api/ajax';
import { Captcha } from './captcha';
import { sendOtpAnalytics } from '../analytics';
import { useOtpCaptchaFlow } from '../composables/use-otp-captcha-flow';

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
				'#NUMBER#': `<strong>${this.maskedUserAuthPhoneNumber}</strong>`,
			});
		},
		isResendSmsAvailable(): boolean
		{
			return (Type.isNumber(this.countdown) && this.countdown <= 0);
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
		if (this.confirmationState?.wasSmsSent())
		{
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
			const sendSms = this.smsSender ?? (() => Ajax.sendAuthSms());

			await sendSms().then((response) => {
				this.applyResendDeadline(response.data);
			}, (response) => {
				this.applyResendDeadline(response.data);
			}).catch((error) => console.error(error));
		},
		applyResendDeadline(data: ?Object)
		{
			if (this.confirmationState === null)
			{
				this.countdown = Type.isNumber(data?.timeLeft) ? data.timeLeft : 0;
				this.startCountdownTimer();

				return;
			}

			const resendAt = resolveResendAt(data?.smsResendAt, data?.timeLeft);
			this.confirmationState.markSmsSent(resendAt);
			this.countdown = resendAt === null ? 0 : getRemainingSecondsFromNow(resendAt);
			this.startCountdownTimer();
		},
		/**
		 * Continues the deadline of a code sent before this view was mounted, so a return from the
		 * call channel neither sends a new code nor restarts the server side interval.
		 */
		restoreResendDeadline()
		{
			const resendAt = this.confirmationState.getSmsResendAt();
			this.countdown = Type.isNumber(resendAt) ? getRemainingSecondsFromNow(resendAt) : 0;

			if (this.countdown > 0)
			{
				this.startCountdownTimer();
			}
		},
		async resendSendSmsCode()
		{
			this.sendAnalytics('sms_repeat_click');
			await this.sendSmsCode();
		},
		startCountdownTimer()
		{
			clearInterval(this.countdownInterval);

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
					<span class="intranet-island-otp-push-sms__description">
						<div v-html="phoneMessage"></div>
					</span>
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
