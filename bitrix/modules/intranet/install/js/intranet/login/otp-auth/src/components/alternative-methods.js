// @vue/component
import { Headline } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { sendOtpAnalytics } from '../analytics';

export const AlternativeMethods = {
	components: {
		Headline,
		BIcon,
	},
	props: {
		canLoginBySms: {
			type: Boolean,
			default: false,
		},
		canLoginByCall: {
			type: Boolean,
			default: false,
		},
		canLoginByEmail: {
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
		canUseMessengerConfirm: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return {
			Outline,
		};
	},
	computed: {
		isPhoneChannelAvailable(): boolean
		{
			return this.canLoginBySms || this.canLoginByCall;
		},
	},
	mounted() {
		this.sendAnalytics('other_type_show');
	},
	methods: {
		showPushOtp()
		{
			this.$emit('back-to-push');
			this.sendAnalytics('choose_auth_type', 'app');
		},
		showSms()
		{
			this.$emit('show-sms');
			this.sendAnalytics('choose_auth_type', 'sms');
		},
		showEmail()
		{
			this.$emit('show-email');
			this.sendAnalytics('choose_auth_type', 'email');
		},
		showRecoveryCodes()
		{
			this.$emit('show-recovery-codes');
			this.sendAnalytics('choose_auth_type', 'code');
		},
		showRecoverAccess()
		{
			this.$emit('show-recover-access');
			this.sendAnalytics('choose_auth_type', 'restore_access');
		},
		showMessengerConfirm()
		{
			this.$emit('show-messenger-confirm');
			this.sendAnalytics('choose_auth_type', 'messenger');
		},
		showApplicationOfflineCode()
		{
			this.$emit('application-offline-code');
			this.sendAnalytics('choose_auth_type', 'offline_code');
		},
		focusMessengerConfirmEntry(): void
		{
			this.$refs.messengerConfirmEntry?.focus();
		},
		sendAnalytics(event, type = null)
		{
			const options = {
				event,
			};

			if (type)
			{
				options.type = type;
			}

			sendOtpAnalytics(options);
		},
	},
	template: `
		<div
			v-if="!isDeviceConnectSkipped"
			data-testid="bx-intranet-2fa-alternative-methods-back-to-push"
			class="intranet-back-button"
			@click="showPushOtp"
		>
			<i class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
		</div>

		<div class="intranet-island-otp-push-alternative__wrapper">

			<Headline size='lg' class="intranet-form-title --padding">
				{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_ALTERNATIVE_WAY_TITLE') }}
			</Headline>

			<div class="intranet-island-otp-push-alternative-items__wrapper">
				<button
					v-if="canUseMessengerConfirm"
					ref="messengerConfirmEntry"
					type="button"
					data-testid="bx-intranet-2fa-alternative-methods-messenger-confirm"
					class="intranet-island-otp-push-alternative__item --button"
					@click="showMessengerConfirm"
				>
					<BIcon :name="Outline.CHATS_WITH_CHECK" class="intranet-island-otp-push-alternative-item__icon"/>
					<span>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM') }}</span>
				</button>
				<div data-testid="bx-intranet-2fa-alternative-methods-email" v-if="canLoginByEmail" class="intranet-island-otp-push-alternative__item" @click="showEmail">
					<i class="ui-icon-set --o-mail intranet-island-otp-push-alternative-item__icon"></i>
					<span>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_EMAIL') }}</span>
				</div>
				<div data-testid="bx-intranet-2fa-alternative-methods-sms" v-if="isPhoneChannelAvailable" class="intranet-island-otp-push-alternative__item" @click="showSms">
					<i class="ui-icon-set --o-phone-up intranet-island-otp-push-alternative-item__icon"></i>
					<span>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PHONE_NUMBER') }}</span>
				</div>
				<div data-testid="bx-intranet-2fa-alternative-methods-recovery-codes" v-if="isRecoveryCodesEnabled" class="intranet-island-otp-push-alternative__item" @click="showRecoveryCodes">
					<i class="ui-icon-set --o-key intranet-island-otp-push-alternative-item__icon"></i>
					<span>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVERY_CODES') }}</span>
				</div>
				<div data-testid="bx-intranet-2fa-alternative-methods-offline-code" v-if="!isDeviceConnectSkipped" class="intranet-island-otp-push-alternative__item" @click="showApplicationOfflineCode">
					<i class="ui-icon-set --o-shield-checked intranet-island-otp-push-alternative-item__icon"></i>
					<span>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_APPLICATION_OFFLINE_CODE') }}</span>
				</div>
				<span data-testid="bx-intranet-2fa-alternative-methods-recover-access" class="intranet-island-otp-push__link --gray --underline" @click="showRecoverAccess">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_TITLE') }}
				</span>
			</div>
		</div>
	`,
};
