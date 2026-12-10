/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
this.BX.Intranet.Login = this.BX.Intranet.Login || {};
(function (exports, main_core, main_qrcode, ui_a11y, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_alert, ui_system_alert_vue, ui_system_typography_vue, ui_type, ui_vue3_components_button, intranet_login_otpAuth, intranet_phoneConfirmation) {
	'use strict';

	const PhoneCallStatus = Object.freeze({
		Starting: 'starting',
		Waiting: 'waiting',
		Expired: 'expired',
		Error: 'error'
	});

	// The generator names its own image, so the accessible name of the labelled container stays the only one.
	const hideGeneratedQrCode = element => {
		for (const node of element.children) {
			node.setAttribute('aria-hidden', 'true');
		}
	};
	const QR_CODE_SIZE = 162;
	const renderCallQrCode = (element, callLink, size = QR_CODE_SIZE) => {
		main_core.Dom.clean(element);

		// eslint-disable-next-line no-undef
		new QRCode(element, {
			text: callLink,
			width: size,
			height: size,
			colorDark: '#000000',
			colorLight: '#ffffff',
			// eslint-disable-next-line no-undef
			correctLevel: QRCode.CorrectLevel.H
		});
	};

	// @vue/component
	const PhoneCall = {
		name: 'IntranetLoginOtpAuthPhoneCall',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			Captcha: intranet_login_otpAuth.Captcha,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			callAttempt: {
				type: Object,
				default: null
			},
			errorMessage: {
				type: String,
				default: ''
			},
			isRetryWaiting: {
				type: Boolean,
				default: false
			},
			isMobile: {
				type: Boolean,
				default: false
			},
			canLoginBySms: {
				type: Boolean,
				default: false
			},
			isDeviceConnectSkipped: {
				type: Boolean,
				default: false
			},
			captchaCode: {
				type: String,
				default: ''
			},
			isCaptchaVisible: {
				type: Boolean,
				default: false
			},
			isExpired: {
				type: Boolean,
				default: false
			},
			qrRenderer: {
				type: Function,
				default: null
			}
		},
		emits: ['request-call', 'retry-call', 'call-expired', 'submit-captcha', 'switch-to-sms', 'show-alternatives', 'back-to-push'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				remainingSeconds: 0,
				hasDeadlinePassed: false,
				timerInterval: null
			};
		},
		computed: {
			hasCallAttempt() {
				return Boolean(this.providerPhoneNumber);
			},
			providerPhoneNumber() {
				return this.callAttempt?.providerPhoneNumber ?? '';
			},
			// The dial link and the QR code keep E.164, only the visible number follows the national mask.
			formattedPhoneNumber() {
				try {
					const formattedPhoneNumber = ui_type.PhoneFormatter.formatValue(this.providerPhoneNumber);
					return main_core.Type.isStringFilled(formattedPhoneNumber) ? formattedPhoneNumber : this.providerPhoneNumber;
				} catch {
					return this.providerPhoneNumber;
				}
			},
			callLink() {
				return intranet_phoneConfirmation.buildCallLink(this.providerPhoneNumber);
			},
			status() {
				if (this.errorMessage) {
					return PhoneCallStatus.Error;
				}

				// An expiry the runtime has not renewed may reach a screen already waiting for a new number.
				if (this.isExpired) {
					return PhoneCallStatus.Expired;
				}
				if (!this.hasCallAttempt) {
					return PhoneCallStatus.Starting;
				}
				return this.hasDeadlinePassed ? PhoneCallStatus.Expired : PhoneCallStatus.Waiting;
			},
			isWaiting() {
				return this.status === PhoneCallStatus.Waiting;
			},
			isCallExpired() {
				return this.status === PhoneCallStatus.Expired;
			},
			// An expired attempt keeps its number in place, dimmed, while the retry asks for a new one.
			isAttemptInactive() {
				return this.isCallExpired && this.hasCallAttempt;
			},
			isAttemptVisible() {
				return this.isWaiting || this.isAttemptInactive;
			},
			isRetryAvailable() {
				return this.isCallExpired || this.status === PhoneCallStatus.Error;
			},
			isQrCodeVisible() {
				return !this.isMobile && this.isAttemptVisible;
			},
			description() {
				if (this.status === PhoneCallStatus.Starting) {
					return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DESCRIPTION_PENDING');
				}
				if (!this.isAttemptVisible) {
					return '';
				}
				return this.isMobile ? this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DESCRIPTION_MOBILE') : this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_DESCRIPTION_DESKTOP');
			},
			qrCodeLabel() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_QR_LABEL', {
					'#PHONE_NUMBER#': this.providerPhoneNumber
				});
			},
			timerText() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_TIMER', {
					'#TIME#': intranet_phoneConfirmation.formatRemainingTime(this.remainingSeconds)
				});
			},
			statusText() {
				const messageByStatus = {
					[PhoneCallStatus.Starting]: 'INTRANET_AUTH_OTP_CALL_STATUS_STARTING',
					[PhoneCallStatus.Expired]: 'INTRANET_AUTH_OTP_CALL_STATUS_EXPIRED'
				};
				const messageId = messageByStatus[this.status];
				return messageId ? this.$Bitrix.Loc.getMessage(messageId) : '';
			},
			statusClassName() {
				return {
					'intranet-otp-phone-call__status-text': true,
					'--alert': this.isCallExpired
				};
			}
		},
		watch: {
			callAttempt: {
				handler() {
					this.restartAttempt();
				},
				immediate: true
			},
			isCaptchaVisible(isVisible) {
				if (!isVisible) {
					this.resumeTimer();
					return;
				}
				this.freezeForCaptcha();
			}
		},
		mounted() {
			if (this.isCaptchaVisible) {
				this.freezeForCaptcha();
			}
			this.showQrCode();
			this.$emit('request-call');
			intranet_login_otpAuth.sendOtpAnalytics({
				event: intranet_login_otpAuth.OtpCallAnalyticsEvent.Show
			});
		},
		updated() {
			this.showQrCode();
		},
		beforeUnmount() {
			this.stopTimer();
		},
		methods: {
			restartAttempt() {
				this.hasDeadlinePassed = false;
				this.stopTimer();
				if (!this.hasCallAttempt) {
					this.remainingSeconds = 0;
					return;
				}
				this.tickTimer();
				if (!this.hasDeadlinePassed) {
					this.timerInterval = setInterval(() => this.tickTimer(), 1000);
				}
			},
			// The call behind the captcha is already confirmed: its deadline has nothing left to reach.
			freezeForCaptcha() {
				this.stopTimer();
				ui_a11y.LiveAnnouncer.announce(this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_CAPTCHA_ANNOUNCE'), 'assertive');
				this.$nextTick(() => this.focusCaptcha());
			},
			// The captcha froze the countdown, so the deadline could have passed while the user was reading it.
			resumeTimer() {
				if (this.hasDeadlinePassed || this.timerInterval !== null) {
					return;
				}
				this.restartAttempt();
			},
			tickTimer() {
				this.remainingSeconds = intranet_phoneConfirmation.getRemainingSecondsFromNow(this.callAttempt.expiresAt);
				if (this.remainingSeconds <= 0) {
					this.expire();
				}
			},
			expire() {
				this.stopTimer();
				this.hasDeadlinePassed = true;
				this.$emit('call-expired');
			},
			stopTimer() {
				if (this.timerInterval !== null) {
					clearInterval(this.timerInterval);
					this.timerInterval = null;
				}
			},
			showQrCode() {
				const qrCodeNode = this.$refs.qrCode;
				if (!qrCodeNode || qrCodeNode.dataset.callLink === this.callLink) {
					return;
				}
				qrCodeNode.dataset.callLink = this.callLink;
				(this.qrRenderer ?? renderCallQrCode)(qrCodeNode, this.callLink, QR_CODE_SIZE);
				hideGeneratedQrCode(qrCodeNode);
			},
			focusCaptcha() {
				const form = this.$refs.captchaForm;
				if (!form) {
					return;
				}
				const field = form.captcha_word;
				if (field) {
					field.focus();
					return;
				}
				form.setAttribute('tabindex', '-1');
				form.focus();
			},
			retryCall() {
				if (this.isRetryWaiting) {
					return;
				}
				this.$emit('retry-call');
			},
			submitCaptcha() {
				this.$emit('submit-captcha', this.$refs.captchaForm?.captcha_word?.value ?? '');
			},
			switchToSms() {
				this.$emit('switch-to-sms');
			},
			// Without a connected device the push screen offers nothing, so the way back leads to the factor list.
			goBack() {
				this.$emit(this.isDeviceConnectSkipped ? 'show-alternatives' : 'back-to-push');
			}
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
	`
	};

	exports.PhoneCall = PhoneCall;
	exports.PhoneCallStatus = PhoneCallStatus;
	exports.QR_CODE_SIZE = QR_CODE_SIZE;
	exports.hideGeneratedQrCode = hideGeneratedQrCode;
	exports.renderCallQrCode = renderCallQrCode;

})(this.BX.Intranet.Login.PhoneCallScreen = this.BX.Intranet.Login.PhoneCallScreen || {}, BX, BX, BX.UI.Accessibility, BX.UI.IconSet, window, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System.Typography.Vue, BX.Ui, BX.Vue3.Components, BX.Intranet.Login, BX.Intranet.PhoneConfirmation);
//# sourceMappingURL=phone-call.bundle.js.map
