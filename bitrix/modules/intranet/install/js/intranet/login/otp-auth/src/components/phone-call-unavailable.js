/**
 * The extension of the call screen never arrived. The page of the second factor comes by POST, so a
 * reload asks the user to resend the form: the step itself has to carry every way out of the channel.
 * Its phrases belong to the otp-auth extension, because the lang of the call screen is exactly what
 * failed to load.
 */
// @vue/component
export const PhoneCallUnavailable = {
	props: {
		canLoginBySms: {
			type: Boolean,
			default: false,
		},
		isScreenRetryWaiting: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'retry-screen',
		'switch-to-sms',
		'show-alternatives',
	],
	methods: {
		retryScreen(): void
		{
			this.$emit('retry-screen');
		},
		switchToSms(): void
		{
			this.$emit('switch-to-sms');
		},
		showAlternatives(): void
		{
			this.$emit('show-alternatives');
		},
	},
	template: `
		<div class="intranet-otp-phone-call-fallback" data-testid="bx-intranet-2fa-phone-call-unavailable">
			<div class="intranet-island-otp-push-sms__wrapper">
				<span role="alert" class="intranet-island-otp-push-sms__description">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_ERROR') }}
				</span>
				<button
					type="button"
					class="intranet-text-btn ui-btn ui-btn-lg ui-btn-success --wide"
					data-testid="bx-intranet-2fa-phone-call-unavailable-retry"
					:disabled="isScreenRetryWaiting"
					@click="retryScreen"
				>
					<span class="intranet-text-btn__content-wrapper">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SCREEN_RETRY') }}
					</span>
					<span class="intranet-text-btn__spinner" v-show="isScreenRetryWaiting"></span>
				</button>
				<span
					v-if="canLoginBySms"
					role="button"
					tabindex="0"
					class="intranet-island-otp-push__link"
					data-testid="bx-intranet-2fa-phone-call-unavailable-sms"
					@click="switchToSms"
					@keydown.enter="switchToSms"
					@keydown.space.prevent="switchToSms"
				>
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_SMS') }}
				</span>
				<span
					role="button"
					tabindex="0"
					class="intranet-island-otp-push__link"
					data-testid="bx-intranet-2fa-phone-call-unavailable-alternative"
					@click="showAlternatives"
					@keydown.enter="showAlternatives"
					@keydown.space.prevent="showAlternatives"
				>
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_ALTERNATIVE_WAY') }}
				</span>
			</div>
		</div>
	`,
};
