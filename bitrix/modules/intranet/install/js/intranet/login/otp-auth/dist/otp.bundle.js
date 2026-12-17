/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, ui_vue3, main_core, ui_vue3_pinia, pull_client, intranet_phoneConfirmation, ui_analytics, intranet_login_otpAuth_messengerConfirm, ui_system_typography_vue, ui_vue3_components_button, ui_iconSet_api_vue, ui_iconSet_outline, ui_iconSet_api_core, main_loader, ui_system_alert, ui_system_alert_vue) {
	'use strict';

	class Ajax {
		static sendAuthSms() {
			return main_core.ajax.runAction('intranet.v2.Otp.sendAuthSms', {});
		}
		static sendAuthEmail() {
			return main_core.ajax.runAction('intranet.v2.Otp.sendAuthEmail', {});
		}
		static sendMobilePush(channelTag) {
			return main_core.ajax.runAction('intranet.v2.Otp.sendMobilePush', {
				data: {
					channelTag
				}
			});
		}
		static sendRequestRecoverAccess() {
			return main_core.ajax.runAction('intranet.v2.Otp.sendRequestRecoverAccess', {});
		}
		static getRequestRecoverAccessStatus() {
			return main_core.ajax.runAction('intranet.v2.Otp.getRequestRecoverAccessStatus', {});
		}
		static resetOtpSession() {
			return main_core.ajax.runAction('intranet.v2.Otp.resetOtpSession', {});
		}
		static createConfirmationCallApi() {
			return new intranet_phoneConfirmation.PhoneConfirmationApi(intranet_phoneConfirmation.ConfirmationScenario.Login);
		}
	}

	const OtpCallAnalyticsEvent = Object.freeze({
		Show: 'show_call_confirmation',
		Success: 'call_confirmation_success',
		Expired: 'call_confirmation_expired',
		Unavailable: 'call_confirmation_unavailable',
		SwitchToSms: 'switch_call_to_sms'
	});
	let userId = null;
	function configureOtpAnalytics(options = {}) {
		const normalizedUserId = Number(options.userId);
		userId = Number.isFinite(normalizedUserId) && normalizedUserId > 0 ? normalizedUserId : null;
	}
	function prepareOtpAnalyticsData(data) {
		const preparedData = {
			tool: 'security',
			category: 'fa_auth_form',
			...data
		};
		if (userId !== null) {
			preparedData.p5 = String(userId);
		}
		return preparedData;
	}
	function sendOtpAnalytics(data) {
		ui_analytics.sendData(prepareOtpAnalyticsData(data));
	}

	/**
	 * Confirmation call of the deferred login. The lifecycle of the attempt belongs to the shared
	 * runtime, the login screen brings the api of its own scenario and the analytics of the auth form.
	 */
	class ConfirmationCallRuntime extends intranet_phoneConfirmation.CallRuntime {
		constructor(options = {}) {
			super({
				...options,
				api: options.api ?? Ajax.createConfirmationCallApi(),
				analytics: {
					switchToSms: () => sendOtpAnalytics({
						event: OtpCallAnalyticsEvent.SwitchToSms
					}),
					success: () => sendOtpAnalytics({
						event: OtpCallAnalyticsEvent.Success
					}),
					failure: status => sendOtpAnalytics({
						event: status === intranet_phoneConfirmation.CallStatus.Expired ? OtpCallAnalyticsEvent.Expired : OtpCallAnalyticsEvent.Unavailable
					})
				}
			});
		}
	}

	function useOtpCaptchaFlow(options = {}) {
		const {
			mainBlockVisibleKey = 'isMainBlockVisible',
			captchaBlockVisibleKey = 'isCaptchaBlockVisible',
			waitingKey = 'isWaiting'
		} = options;
		return {
			showCaptcha() {
				this[mainBlockVisibleKey] = false;
				this[captchaBlockVisibleKey] = true;
			},
			handleFormSubmit(event) {
				if (this.captchaCode) {
					event.preventDefault();
					this.showCaptcha();
				} else {
					this[waitingKey] = true;
					this.$emit('form-submit');
				}
			},
			handleCodeComplete() {
				this.$nextTick(() => {
					if (this.captchaCode) {
						this.showCaptcha();
					} else {
						this[waitingKey] = true;
						this.$emit('form-submit');
						const formRef = this.$refs?.authForm;
						if (formRef) {
							formRef.submit();
						}
					}
				});
			}
		};
	}

	// @vue/component
	const Captcha = {
		components: {
			Headline: ui_system_typography_vue.Headline
		},
		props: {
			captchaCode: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isWaiting: false
			};
		},
		computed: {
			getCaptchaSrc() {
				return `/bitrix/tools/captcha.php?captcha_sid=${this.captchaCode}`;
			}
		},
		methods: {
			onSubmitForm() {
				this.isWaiting = true;
			}
		},
		// The key drops the spent picture together with the word typed for it: a sid replaced in place
		// would leave the answered image and the answer itself on the screen.
		template: `
		<div :key="captchaCode" class="intranet-island-otp-captcha__wrapper">
			<Headline size='md' class="intranet-form-add-block__headline --margin">
				{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CAPTCHA_PROMT') }}
			</Headline>
			<div class="intranet-text-captcha_item">
				<input type="hidden" name="captcha_sid" :value="captchaCode" class="login-inp"/>
				<img :src="getCaptchaSrc" width="180" height="40" alt="CAPTCHA"/>
			</div>
			<div class="intranet-text-input intranet-login-enter-form__login">
				<input
					type="text"
					name="captcha_word"
					:placeholder="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CAPTCHA_PROMT')"
					maxlength="50"
					value=""
					class="ui-ctl-element intranet-text-input__field"
				/>
			</div>
	
			<button
				class="intranet-text-btn ui-btn ui-btn-lg ui-btn-success --wide"
				type="submit"
				@click="onSubmitForm"
			>
				<span class="intranet-text-btn__content-wrapper">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONTINUE_BUTTON') }}
				</span>
				<span class="intranet-text-btn__spinner" v-show="isWaiting"></span>
			</button>
		</div>
	`
	};

	// @vue/component
	const LegacyOtp = {
		components: {
			Headline: ui_system_typography_vue.Headline,
			Captcha,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			authUrl: {
				type: String,
				required: true
			},
			authOtpHelpLink: {
				type: String,
				default: ''
			},
			accountChangeUrl: {
				type: String,
				default: ''
			},
			backButtonLabel: {
				type: String,
				default: ''
			},
			rememberOtp: {
				type: Boolean,
				default: false
			},
			captchaCode: {
				type: String,
				default: ''
			},
			userData: {
				type: Object,
				default: null
			},
			errorMessage: {
				type: String,
				default: null
			},
			canUseMessengerConfirm: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isWaiting: false,
				csrfToken: null,
				isOtpBlockVisible: true,
				isCaptchaBlockVisible: false
			};
		},
		computed: {
			photoImage() {
				return `url('${this.userData?.photoUrl}')`;
			}
		},
		mounted() {
			if (this.$refs.modalInput) {
				this.$refs.modalInput.focus();
			}
		},
		methods: {
			...useOtpCaptchaFlow({
				mainBlockVisibleKey: 'isOtpBlockVisible'
			}),
			onSubmitForm() {
				this.handleFormSubmit(event);
			},
			showMessengerConfirm() {
				this.$emit('show-messenger-confirm');
				sendOtpAnalytics({
					event: 'choose_auth_type',
					type: 'messenger'
				});
			},
			focusMessengerConfirmEntry() {
				this.$refs.messengerConfirmEntry?.querySelector('button')?.focus();
			}
		},
		template: `
		<form ref="authForm" name="form_auth" method="post" target="_top" :action="authUrl">
			<input type="hidden" name="AUTH_FORM" value="Y" />
			<input type="hidden" name="TYPE" value="OTP" />
			<input type="hidden" name="OTP_AUTHENTICATION_METHOD" value="otp" />
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')" />

			<div v-show="isOtpBlockVisible">
				<a
					v-if="accountChangeUrl"
					:href="accountChangeUrl"
					:aria-label="backButtonLabel"
					class="intranet-back-button"
				>
					<i aria-hidden="true" class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
				</a>
				<div class="intranet-island-otp-push-legacy-otp__wrapper">
					<Headline size='lg' class="intranet-form-title">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_TITLE') }}
					</Headline>
					<div class="intranet-login-enter-form intranet-logging-in__login-form">
						<div v-if="errorMessage" class="intranet-login-error-block" v-html="errorMessage"></div>

						<div v-if="userData" class="intranet-account-card">
							<div class="intranet-account-card__user-wrapper">
								<div class="intranet-account-card__user">
									<span class="intranet-account-card__avatar intranet-account-card__avatar--email"
											:style="userData?.photoUrl ? { backgroundImage: photoImage } : {}"
									></span>
									<div class="intranet-account-card__details-wrapper">
										<div v-if="userData?.fullName" class="intranet-account-card__full-name">{{ userData.fullName }}</div>
										<div class="intranet-account-card__login">{{ userData.login }}</div>
									</div>
								</div>
							</div>
						</div>

						<h4 class="intranet-form-add-block__title --margin">
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PLACEHOLDER') }}
						</h4>

						<div class="intranet-login-enter-form__login-wrapper">
							<div class="intranet-text-input intranet-login-enter-form__login">
								<input
									type="text"
									name="USER_OTP"
									class="ui-ctl-element intranet-text-input__field"
									maxlength="50"
									value=""
									autocomplete="off"
									ref="modalInput"
								/>
							</div>
						</div>
						<button
							class="intranet-text-btn intranet-text-btn__reg ui-btn ui-btn-lg ui-btn-success"
							type="submit"
							@click="onSubmitForm($event)"
						>
							<span class="intranet-text-btn__content-wrapper">
								{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONTINUE_BUTTON') }}
							</span>
							<span class="intranet-text-btn__spinner" v-show="isWaiting"></span>
						</button>
						<div v-if="rememberOtp" class="intranet-base-checkbox intranet-password-enter-form__remember-me">
							<input type="checkbox" id="OTP_REMEMBER" name="OTP_REMEMBER" value="Y" class="login-checkbox-user-remember"/>
							<label for="OTP_REMEMBER" class="login-item-checkbox-label">&nbsp;
								{{ this.$Bitrix.Loc.getMessage("INTRANET_AUTH_OTP_REMEMBER_ME") }}
							</label>
						</div>
						<div
							v-if="canUseMessengerConfirm"
							ref="messengerConfirmEntry"
							class="intranet-island-otp-legacy-otp__messenger-confirm"
						>
							<UiButton
								:text="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_ENTRY')"
								:style="AirButtonStyle.PLAIN_ACCENT"
								:size="ButtonSize.MEDIUM"
								:dataset="{ testid: 'bx-intranet-2fa-legacy-otp-messenger-confirm' }"
								@click="showMessengerConfirm"
							/>
						</div>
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
		<Teleport to=".intranet-body__footer-right" v-if="authOtpHelpLink">
			<button class="intranet-help-widget intranet-page-base__help">
				<i class="ui-icon-set intranet-help-widget__icon"></i>
				<a class="intranet-help-widget__text" :href="authOtpHelpLink">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_HELP') }}
				</a>
			</button>
		</Teleport>
	`
	};

	const usePushOtpStore = ui_vue3_pinia.defineStore('pushOtp', {
		state: () => ({
			isPushDisabled: true,
			cooldownSecondsLeft: 0,
			cooldownIntervalId: null
		}),
		getters: {
			isCountdownVisible: state => state.isPushDisabled && state.cooldownSecondsLeft > 0
		},
		actions: {
			startCooldown(seconds) {
				const cooldown = Number(seconds);
				if (!cooldown || cooldown <= 0) {
					this.stopCooldown();
					return;
				}
				this.cooldownSecondsLeft = Math.floor(cooldown);
				this.isPushDisabled = true;
				this.stopCooldownTimer();
				this.cooldownIntervalId = setInterval(() => {
					if (this.cooldownSecondsLeft <= 1) {
						this.stopCooldown();
						return;
					}
					this.cooldownSecondsLeft -= 1;
				}, 1000);
			},
			stopCooldown() {
				this.stopCooldownTimer();
				this.isPushDisabled = false;
				this.cooldownSecondsLeft = 0;
			},
			stopCooldownTimer() {
				if (this.cooldownIntervalId) {
					clearInterval(this.cooldownIntervalId);
					this.cooldownIntervalId = null;
				}
			},
			initCooldown(defaultCooldown) {
				if (defaultCooldown > 0) {
					this.startCooldown(defaultCooldown);
				} else {
					this.isPushDisabled = false;
					this.cooldownSecondsLeft = 0;
				}
			},
			getCooldownSeconds(config, defaultCooldown = 5) {
				const seconds = Number(config?.cooldownSeconds);
				return Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : defaultCooldown;
			}
		}
	});

	const failureDetailsPopupId = 'intranet-push-otp-failure-details';
	const failureDetailsPopupContainerId = `${failureDetailsPopupId}-popup`;
	const failureDetailsCloseDelay = 200;
	const failureDetailsPopupMaxWidth = 400;
	const failureDetailsPopupViewportOffset = 32;

	// @vue/component
	const PushOtp = {
		name: 'PushOtp',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Captcha,
			Headline: ui_system_typography_vue.Headline,
			Popup: ui_vue3.BitrixVue.defineAsyncComponent('ui.vue3.components.popup', 'Popup'),
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			pushOtpConfig: {
				type: Object,
				default: null
			},
			authUrl: {
				type: String,
				required: true
			},
			accountChangeUrl: {
				type: String,
				default: ''
			},
			backButtonLabel: {
				type: String,
				default: ''
			},
			rememberOtp: {
				type: Boolean,
				default: false
			},
			captchaCode: {
				type: String,
				default: ''
			},
			userDevice: {
				type: Object,
				default: () => ({})
			},
			errorMessage: {
				type: String,
				default: null
			},
			showPushOtpFailureDetails: {
				type: Boolean,
				default: false
			},
			isAlternativeMethodsAvailable: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			const store = usePushOtpStore();
			return {
				Outline: ui_iconSet_api_vue.Outline,
				store
			};
		},
		data() {
			const userDevice = this.userDevice ?? {};
			return {
				isPushBlockVisible: true,
				isCaptchaBlockVisible: false,
				isUserDeviceVisible: Object.keys(userDevice).length > 0,
				isRememberChecked: localStorage.getItem('OTP_REMEMBER_CHECKED') === 'Y',
				isFailureDetailsShown: false,
				isFailureDetailsPinned: false,
				isFailureDetailsButtonHovered: false,
				isFailureDetailsPopupHovered: false,
				isFailureDetailsButtonFocused: false,
				failureDetailsCloseTimer: null,
				failureDetailsViewportWidth: window.innerWidth
			};
		},
		computed: {
			failureDetailsPopupId() {
				return failureDetailsPopupId;
			},
			failureDetailsPopupOptions() {
				return {
					id: failureDetailsPopupContainerId,
					bindElement: this.$refs.failureDetailsAnchor,
					bindOptions: {
						position: 'top',
						forceBindPosition: true
					},
					width: this.failureDetailsPopupWidth,
					padding: 0,
					autoHide: true,
					autoHideHandler: ({
						target
					}) => this.shouldAutoHideFailureDetails(target),
					closeByEsc: true,
					closeIcon: false,
					angle: true,
					offsetTop: 6,
					targetContainer: document.body,
					borderRadius: 'var(--ui-border-radius-3xl)',
					className: 'intranet-push-otp-failure-details-popup'
				};
			},
			failureDetailsPopupWidth() {
				return Math.min(failureDetailsPopupMaxWidth, Math.max(0, this.failureDetailsViewportWidth - failureDetailsPopupViewportOffset));
			},
			deviceIconClass() {
				return this.userDevice?.icon ? `intranet-island-otp__device-icon--${this.userDevice.icon}` : '';
			},
			isCountdownVisible() {
				return this.store.isCountdownVisible;
			},
			isPushDisabled() {
				return this.store.isPushDisabled;
			},
			cooldownSecondsLeft() {
				return this.store.cooldownSecondsLeft;
			}
		},
		mounted() {
			main_core.Event.bind(window, 'resize', this.onFailureDetailsViewportResize);
			sendOtpAnalytics({
				event: 'show'
			});
		},
		beforeUnmount() {
			main_core.Event.unbind(window, 'resize', this.onFailureDetailsViewportResize);
			this.clearFailureDetailsCloseTimer();
		},
		methods: {
			...useOtpCaptchaFlow({
				mainBlockVisibleKey: 'isPushBlockVisible'
			}),
			repeatPush() {
				if (this.store.isPushDisabled || !this.pushOtpConfig) {
					return;
				}
				const cooldownSeconds = this.store.getCooldownSeconds(this.pushOtpConfig);
				Ajax.sendMobilePush(this.pushOtpConfig.channelTag).then(() => {
					this.store.startCooldown(cooldownSeconds);
				}).catch(() => {
					this.store.startCooldown(cooldownSeconds);
				});
			},
			showAlternatives() {
				if (this.isAlternativeMethodsAvailable) {
					this.$emit('show-alternatives');
				} else {
					this.$emit('show-recover-access');
				}
				sendOtpAnalytics({
					event: 'other_type_click'
				});
			},
			onRememberChange(event) {
				this.isRememberChecked = event.target.checked;
				if (this.isRememberChecked) {
					localStorage.setItem('OTP_REMEMBER_CHECKED', 'Y');
				} else {
					localStorage.removeItem('OTP_REMEMBER_CHECKED');
				}
			},
			showFailureDetails() {
				this.clearFailureDetailsCloseTimer();
				this.isFailureDetailsShown = true;
			},
			onFailureDetailsButtonMouseEnter() {
				this.isFailureDetailsButtonHovered = true;
				this.showFailureDetails();
			},
			onFailureDetailsButtonMouseLeave() {
				this.isFailureDetailsButtonHovered = false;
				this.scheduleFailureDetailsClose();
			},
			onFailureDetailsButtonFocus() {
				this.isFailureDetailsButtonFocused = true;
				this.showFailureDetails();
			},
			onFailureDetailsButtonBlur() {
				this.isFailureDetailsButtonFocused = false;
				this.scheduleFailureDetailsClose();
			},
			onFailureDetailsButtonClick() {
				this.isFailureDetailsPinned = !this.isFailureDetailsShown || !this.isFailureDetailsPinned;
				this.isFailureDetailsShown = this.isFailureDetailsPinned;
				this.clearFailureDetailsCloseTimer();
			},
			onFailureDetailsPopupMouseEnter() {
				this.isFailureDetailsPopupHovered = true;
				this.clearFailureDetailsCloseTimer();
			},
			onFailureDetailsPopupMouseLeave() {
				this.isFailureDetailsPopupHovered = false;
				this.scheduleFailureDetailsClose();
			},
			onFailureDetailsPopupClose() {
				this.isFailureDetailsShown = false;
				this.isFailureDetailsPinned = false;
			},
			onFailureDetailsViewportResize() {
				this.failureDetailsViewportWidth = window.innerWidth;
				this.$nextTick(() => {
					const popup = this.$refs.failureDetailsPopup;
					popup?.getPopupInstance().setWidth(this.failureDetailsPopupWidth);
					popup?.adjustPosition();
				});
			},
			shouldAutoHideFailureDetails(target) {
				const button = this.$refs.failureDetailsButton;
				const isButtonTarget = target === button || button?.contains(target);
				const isPopupTarget = Boolean(target?.closest?.(`#${failureDetailsPopupContainerId}, #${failureDetailsPopupId}`));
				return !isButtonTarget && !isPopupTarget;
			},
			scheduleFailureDetailsClose() {
				this.clearFailureDetailsCloseTimer();
				this.failureDetailsCloseTimer = setTimeout(() => {
					if (!this.isFailureDetailsPinned && !this.isFailureDetailsButtonHovered && !this.isFailureDetailsPopupHovered && !this.isFailureDetailsButtonFocused) {
						this.isFailureDetailsShown = false;
					}
				}, failureDetailsCloseDelay);
			},
			clearFailureDetailsCloseTimer() {
				if (this.failureDetailsCloseTimer !== null) {
					clearTimeout(this.failureDetailsCloseTimer);
					this.failureDetailsCloseTimer = null;
				}
			}
		},
		template: `
		<form ref="authForm" name="form_auth" method="post" target="_top" :action="authUrl">
			<input type="hidden" name="AUTH_FORM" value="Y" />
			<input type="hidden" name="TYPE" value="OTP" />
			<input type="hidden" name="OTP_AUTHENTICATION_METHOD" value="push" />
			<input type="hidden" name="USER_OTP" />
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')"/>

			<a
				v-if="isPushBlockVisible && accountChangeUrl"
				:href="accountChangeUrl"
				:aria-label="backButtonLabel"
				class="intranet-back-button --push"
				data-testid="bx-intranet-2fa-push-back-button"
			>
				<i aria-hidden="true" class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
			</a>
			<div v-show="isPushBlockVisible" class="intranet-island-otp-push__wrapper">
				<Headline size='lg' class="intranet-form-title">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONFIRM_AUTH') }}
				</Headline>
				<div v-if="!showPushOtpFailureDetails && errorMessage" class="intranet-otp-error-block" v-html="errorMessage"></div>
				<div class="intranet-island-otp-push__main-content">
					<div class="intranet-island-otp-push__description">
						<span class="intranet-island-otp-push__description_text">
							<span>{{ this.$Bitrix.Loc.getMessage("INTRANET_AUTH_OTP_PUSH_SENDED") }}&nbsp;</span>
							<span>{{ this.$Bitrix.Loc.getMessage("INTRANET_AUTH_OTP_CONFIRM_TEXT") }}</span>
						</span>
						<div class="intranet-island-otp-push__arrow"
							 :class="{ '--low': !isUserDeviceVisible }"
						>
						</div>
						<div v-if="isUserDeviceVisible" class="intranet-island-otp__device-row">
							<div class="intranet-island-otp__device-icon"
								 :class="deviceIconClass"
							></div>
							{{ this.userDevice.model }}
						</div>
						<div v-if="rememberOtp" class="intranet-base-checkbox intranet-password-enter-form__remember-me">
							<input type="checkbox" id="OTP_REMEMBER" name="OTP_REMEMBER" value="Y" class="login-checkbox-user-remember"
								:checked="isRememberChecked"
								@change="onRememberChange"
							/>
							<label for="OTP_REMEMBER" class="login-item-checkbox-label">
								{{ this.$Bitrix.Loc.getMessage("INTRANET_AUTH_OTP_REMEMBER_ME") }}
							</label>
						</div>
					</div>
					<div class="intranet-island-otp-push__mobile"></div>
				</div>
				<div
					v-if="showPushOtpFailureDetails && errorMessage"
					data-testid="intranet-push-otp-failure"
					class="intranet-push-otp-failure"
				>
					<BIcon
						class="intranet-push-otp-failure__icon"
						:name="Outline.ALERT_ACCENT"
						:size="24"
						color="var(--ui-color-design-tinted-alert-content-icon)"
					/>
					<div class="intranet-push-otp-failure__content">
						<Text2Xs>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PUSH_FAILURE_MESSAGE') }}</Text2Xs>
						<button
							ref="failureDetailsButton"
							type="button"
							data-testid="intranet-push-otp-failure-details-button"
							class="intranet-push-otp-failure__details-button"
							:aria-expanded="isFailureDetailsShown"
							:aria-controls="failureDetailsPopupId"
							:aria-describedby="isFailureDetailsShown ? failureDetailsPopupId : null"
							@mouseenter="onFailureDetailsButtonMouseEnter"
							@mouseleave="onFailureDetailsButtonMouseLeave"
							@focus="onFailureDetailsButtonFocus"
							@blur="onFailureDetailsButtonBlur"
							@click="onFailureDetailsButtonClick"
						>
							<Text2Xs class="intranet-push-otp-failure__details-label">
								{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MORE') }}
							</Text2Xs>
							<span
								ref="failureDetailsAnchor"
								aria-hidden="true"
								class="intranet-push-otp-failure__details-anchor"
							></span>
						</button>
					</div>
				</div>
				<Popup
					v-if="isFailureDetailsShown"
					ref="failureDetailsPopup"
					:options="failureDetailsPopupOptions"
					@close="onFailureDetailsPopupClose"
				>
					<div
						:id="failureDetailsPopupId"
						data-testid="intranet-push-otp-failure-details"
						class="intranet-push-otp-failure-details"
						role="tooltip"
						@mouseenter="onFailureDetailsPopupMouseEnter"
						@mouseleave="onFailureDetailsPopupMouseLeave"
					>
						<TextSm tag="div" accent class="intranet-push-otp-failure-details__title">
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PUSH_FAILURE_REASONS_TITLE') }}
						</TextSm>
						<ul class="intranet-push-otp-failure-details__list">
							<li class="intranet-push-otp-failure-details__item">
								<div class="intranet-push-otp-failure-details__icon-container">
									<BIcon
										:name="Outline.BROWSER"
										:size="24"
										color="var(--ui-color-accent-main-primary)"
										class="intranet-push-otp-failure-details__icon"
										aria-hidden="true"
									/>
								</div>
								<TextSm>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PUSH_FAILURE_REASON_MULTIPLE_SESSIONS') }}</TextSm>
							</li>
							<li class="intranet-push-otp-failure-details__item">
								<div class="intranet-push-otp-failure-details__icon-container">
									<BIcon
										:name="Outline.CLOCK"
										:size="24"
										color="var(--ui-color-accent-main-primary)"
										class="intranet-push-otp-failure-details__icon"
										aria-hidden="true"
									/>
								</div>
								<TextSm>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PUSH_FAILURE_REASON_DELAY') }}</TextSm>
							</li>
							<li class="intranet-push-otp-failure-details__item">
								<div class="intranet-push-otp-failure-details__icon-container">
									<BIcon
										:name="Outline.REFRESH"
										:size="24"
										color="var(--ui-color-accent-main-primary)"
										class="intranet-push-otp-failure-details__icon"
										aria-hidden="true"
									/>
								</div>
								<TextSm>{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_PUSH_FAILURE_REASON_STALE_PAGE') }}</TextSm>
							</li>
						</ul>
					</div>
				</Popup>
				<div class="intranet-island-otp-push-links__wrapper">
					<span 
						data-testid="bx-intranet-2fa-main-push-resend-push-link"
						class="intranet-island-otp-push__link --repeat-push" 
						:class="{ '--disabled': isPushDisabled }"
						@click="repeatPush"
					>
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RESEND_PUSH') }}
						<template v-if="isCountdownVisible">
							({{ cooldownSecondsLeft }})
						</template>
					</span>
					<span data-testid="bx-intranet-2fa-main-alternative-way" class="intranet-island-otp-push__link" @click="showAlternatives">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_ALTERNATIVE_WAY') }}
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
	`
	};

	// @vue/component
	const AlternativeMethods = {
		components: {
			Headline: ui_system_typography_vue.Headline,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			canLoginBySms: {
				type: Boolean,
				default: false
			},
			canLoginByCall: {
				type: Boolean,
				default: false
			},
			canLoginByEmail: {
				type: Boolean,
				default: false
			},
			isRecoveryCodesEnabled: {
				type: Boolean,
				default: false
			},
			isDeviceConnectSkipped: {
				type: Boolean,
				default: false
			},
			canUseMessengerConfirm: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			isPhoneChannelAvailable() {
				return this.canLoginBySms || this.canLoginByCall;
			}
		},
		mounted() {
			this.sendAnalytics('other_type_show');
		},
		methods: {
			showPushOtp() {
				this.$emit('back-to-push');
				this.sendAnalytics('choose_auth_type', 'app');
			},
			showSms() {
				this.$emit('show-sms');
				this.sendAnalytics('choose_auth_type', 'sms');
			},
			showEmail() {
				this.$emit('show-email');
				this.sendAnalytics('choose_auth_type', 'email');
			},
			showRecoveryCodes() {
				this.$emit('show-recovery-codes');
				this.sendAnalytics('choose_auth_type', 'code');
			},
			showRecoverAccess() {
				this.$emit('show-recover-access');
				this.sendAnalytics('choose_auth_type', 'restore_access');
			},
			showMessengerConfirm() {
				this.$emit('show-messenger-confirm');
				this.sendAnalytics('choose_auth_type', 'messenger');
			},
			showApplicationOfflineCode() {
				this.$emit('application-offline-code');
				this.sendAnalytics('choose_auth_type', 'offline_code');
			},
			focusMessengerConfirmEntry() {
				this.$refs.messengerConfirmEntry?.focus();
			},
			sendAnalytics(event, type = null) {
				const options = {
					event
				};
				if (type) {
					options.type = type;
				}
				sendOtpAnalytics(options);
			}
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
	`
	};

	const CLICK_EVENT = 'click';
	const PASTE_EVENT = 'value-paste';
	const CHANGE_EVENT = 'digit-change';

	// @vue/component
	const DigitInput = {
		props: {
			digitValue: {
				type: String,
				default: '',
				validator: value => /\d/.test(value) || value === ''
			},
			isFocused: {
				type: Boolean,
				default: false
			},
			error: {
				type: String,
				required: true
			}
		},
		emits: [CLICK_EVENT,
		// Contains pasted value as a payload
		PASTE_EVENT,
		// Contains new digit value in form of numeric string as a payload
		CHANGE_EVENT],
		computed: {
			inputExtraClasses() {
				return {
					'intranet-digit-input--filled': this.digitValue !== ''
				};
			},
			inputClass() {
				return `intranet-digit-input${this.error ? ' --error' : ''}`;
			}
		},
		watch: {
			isFocused(needFocus) {
				if (needFocus) {
					this.$el.focus();
				} else {
					this.$el.blur();
				}
			}
		},
		methods: {
			onClick() {
				this.$emit(CLICK_EVENT);
			},
			deselectInputContent() {
				this.$el.selectionStart = this.$el.selectionEnd;
			},
			onPaste(event) {
				const pastedValue = (event.clipboardData || window.clipboardData).getData('text');
				this.$emit(PASTE_EVENT, pastedValue);
			},
			onKeyDown(event) {
				const isShortcutKey = event.ctrlKey || event.altKey || event.metaKey;
				if (!isShortcutKey) {
					event.preventDefault();
				}
				if (/\d/.test(event.key) || event.key === 'Backspace') {
					this.$emit(CHANGE_EVENT, event.key === 'Backspace' ? '' : event.key);
				}
			}
		},
		template: `
		<input
			type="text"
			maxlength="1"
			inputmode="numeric"
			:class="[inputClass, inputExtraClasses]"
			:value="digitValue"
			@click="onClick"
			@keydown="onKeyDown"
			@paste.prevent="onPaste"
		>
	`
	};

	const CODE_CHANGE$1 = 'code-change';
	const CODE_COMPLETE$1 = 'code-complete';

	// @vue/component
	const VerificationCode = {
		components: {
			DigitInput,
			Headline: ui_system_typography_vue.Headline
		},
		props: {
			code: {
				type: String,
				required: true
			},
			label: {
				type: String,
				default: ''
			},
			error: {
				type: String,
				required: true
			},
			// Specifies whether it should be short (4-digit) or long (6-digit) code
			isPhoneCode: {
				type: Boolean,
				default: false
			},
			// Enables spacing between digit groups (e.g., "XXX XXX" for 6-digit codes)
			enableSpacing: {
				type: Boolean,
				default: true
			}
		},
		emits: [
		// Contains changed code in form of numeric string value as a payload
		CODE_CHANGE$1,
		// Emitted when the code is fully filled
		CODE_COMPLETE$1],
		data() {
			return {
				codeArray: [],
				// Indicates what digit input component is currently focused
				focusIndex: -1
			};
		},
		computed: {
			codeLength() {
				return this.isPhoneCode ? 6 : 8;
			},
			hasLabel() {
				return Boolean(this.label);
			},
			isCodeComplete() {
				return this.codeArray.length === this.codeLength && this.codeArray.every(digit => digit !== '');
			}
		},
		watch: {
			code(newValue) {
				this.fillCodeArrayFromCode(newValue);
			}
		},
		created() {
			this.fillCodeArrayFromCode(this.code);
		},
		mounted() {
			this.focusIndex = 0;
		},
		methods: {
			fillCodeArrayFromCode(code) {
				for (let i = 0; i < this.codeLength; i++) {
					this.codeArray[i] = code.length > i ? code[i] : '';
				}
			},
			onDigitChange(changedDigitIndex, newValue) {
				this.updateCodeDigit(changedDigitIndex, newValue);
				if (newValue === '') {
					this.focusPreviousDigitInput(changedDigitIndex);
				} else {
					this.focusNextDigitInput(changedDigitIndex);
				}
				const fullCode = this.codeArray.join('');
				this.$emit(CODE_CHANGE$1, fullCode);
				if (this.isCodeComplete) {
					this.$emit(CODE_COMPLETE$1, fullCode);
				}
			},
			updateCodeDigit(changedDigitIndex, newValue) {
				if (changedDigitIndex >= 0 && changedDigitIndex < this.codeArray.length) {
					this.codeArray[changedDigitIndex] = newValue;
				}
			},
			focusPreviousDigitInput(changedDigitIndex) {
				const previousIndex = changedDigitIndex - 1;
				if (previousIndex >= 0 && this.isNextDigitEmpty(changedDigitIndex)) {
					this.focusIndex = previousIndex;
				}
			},
			isNextDigitEmpty(currentIndex) {
				let nextIndex = currentIndex + 1;
				if (nextIndex >= this.codeLength) {
					nextIndex = this.codeLength - 1;
				}
				return this.codeArray[nextIndex] === '';
			},
			focusNextDigitInput(changedDigitIndex) {
				const nextIndex = changedDigitIndex + 1;
				if (this.isPreviousDigitEmpty(changedDigitIndex)) {
					this.focusIndex = this.calculateLastEmptyDigitIndex();
				} else if (nextIndex < this.codeLength) {
					this.focusIndex = nextIndex;
				}
			},
			isPreviousDigitEmpty(currentDigitIndex) {
				let previousIndex = currentDigitIndex - 1;
				if (previousIndex < 0) {
					previousIndex = 0;
				}
				return this.codeArray[previousIndex] === '';
			},
			calculateLastEmptyDigitIndex() {
				const lastNonEmptyDigitIndex = this.findLastNonEmptyDigitIndex();
				if (lastNonEmptyDigitIndex < 0) {
					return 1;
				}
				const lastEmptyDigitIndex = lastNonEmptyDigitIndex + 1;
				return lastEmptyDigitIndex < this.codeLength - 1 ? lastEmptyDigitIndex + 1 : lastEmptyDigitIndex;
			},
			findLastNonEmptyDigitIndex() {
				if (this.codeArray[0] === '') {
					return -1;
				}
				for (let i = 0; i < this.codeLength; i++) {
					if (this.codeArray[i] === '') {
						return i > 0 ? i - 1 : 0;
					}
				}
				return this.codeLength - 1;
			},
			isShiftedInput(inputIndex) {
				return this.enableSpacing && this.isPhoneCode && inputIndex === this.codeLength / 2;
			},
			onPaste(pastedValue) {
				if (this.isValidNumericCode(pastedValue)) {
					this.fillCodeArrayFromCode(pastedValue);
				} else if (this.isSingleDigit(pastedValue) && this.focusIndex >= 0) {
					this.codeArray[this.focusIndex] = pastedValue;
				}
				const fullCode = this.codeArray.join('');
				this.$emit(CODE_CHANGE$1, fullCode);
				if (this.isCodeComplete) {
					this.$emit(CODE_COMPLETE$1, fullCode);
				}
			},
			isValidNumericCode(someCode) {
				const codeRegExp = new RegExp(`^[0-9]{${this.codeLength}}$`);
				return codeRegExp.test(someCode);
			},
			isSingleDigit(someValue) {
				return /^\d$/.test(someValue);
			},
			onClick(inputIndex) {
				this.focusIndex = inputIndex;
			}
		},
		template: `
		<div class="intranet-verification-code-wrapper">
			<Headline size='xs' v-if="hasLabel" class="intranet-verification-code__label">
				{{ label }}
			</Headline>
			<div class="intranet-verification-code">
				<digit-input
					v-for="digitPos in codeLength"
					class="intranet-verification-code__digit"
					:class="{ 'intranet-verification-code__digit--shifted': isShiftedInput(digitPos - 1) }"
					:key="digitPos"
					:is-focused="focusIndex === (digitPos - 1)"
					:digit-value="codeArray[digitPos - 1] ?? ''"
					:error="error"
					@value-paste="onPaste"
					@click="onClick(digitPos - 1)"
					@digit-change="onDigitChange(digitPos - 1, $event)"
				></digit-input>
			</div>
			<div v-if="error" :class="['intranet-otp-error-block', label ? '--start' : '']" v-html="error"></div>
		</div>
	`
	};

	const pendingSmsRequests = new WeakMap();

	// @vue/component
	const Sms = {
		components: {
			VerificationCode,
			Captcha,
			Headline: ui_system_typography_vue.Headline
		},
		props: {
			authUrl: {
				type: String,
				default: ''
			},
			captchaCode: {
				type: String,
				default: ''
			},
			maskedUserAuthPhoneNumber: {
				type: String,
				default: ''
			},
			errorMessage: {
				type: String,
				default: null
			},
			confirmationState: {
				type: Object,
				default: null
			},
			canLoginByCall: {
				type: Boolean,
				default: false
			},
			smsSender: {
				type: Function,
				default: null
			}
		},
		data() {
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
				countdownInterval: null
			};
		},
		computed: {
			phoneMessage() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_SENDED', {
					'#NUMBER#': `<strong>${main_core.Text.encode(this.maskedUserAuthPhoneNumber)}</strong>`
				});
			},
			isResendSmsAvailable() {
				return !this.isSmsSending && main_core.Type.isNumber(this.countdown) && this.countdown <= 0;
			},
			isCountdownVisible() {
				return this.countdown && this.countdown > 0;
			},
			isCallSwitchAvailable() {
				return this.canLoginByCall && this.confirmationState?.isCompleted() !== true;
			}
		},
		mounted() {
			this.isViewMounted = true;
			const state = this.confirmationState;
			const pendingRequest = state === null ? null : pendingSmsRequests.get(state);
			if (pendingRequest?.phoneRevision === state?.getPhoneRevision()) {
				this.sendSmsCode();
			} else if (state !== null && (state.wasSmsSent() || state.getSmsSendError() !== null)) {
				this.wasSmsSent = state.wasSmsSent();
				this.smsSendError = state.getSmsSendError();
				this.restoreResendDeadline();
			} else {
				this.sendSmsCode();
			}
			this.sendAnalytics('sms_show');
		},
		beforeUnmount() {
			this.isViewMounted = false;
			clearInterval(this.countdownInterval);
		},
		methods: {
			...useOtpCaptchaFlow({
				mainBlockVisibleKey: 'isSmsBlockVisible'
			}),
			onSubmitForm(event) {
				this.handleFormSubmit(event);
			},
			async sendSmsCode() {
				const state = this.confirmationState;
				if (this.isSmsSending || state?.isCompleted()) {
					return;
				}
				this.isSmsSending = true;
				this.wasSmsSent = false;
				this.smsSendError = null;
				const phoneRevision = state?.getPhoneRevision();
				let request = state === null ? null : pendingSmsRequests.get(state);
				if (!request || request.phoneRevision !== phoneRevision) {
					const sendSms = this.smsSender ?? (() => Ajax.sendAuthSms());
					request = {
						phoneRevision,
						promise: null
					};
					request.promise = Promise.resolve().then(sendSms).then(response => this.resolveSmsSend(state, phoneRevision, response, null), response => this.resolveSmsSend(state, phoneRevision, response, this.getSendError())).finally(() => {
						if (state !== null && pendingSmsRequests.get(state) === request) {
							pendingSmsRequests.delete(state);
						}
					});
					if (state !== null) {
						pendingSmsRequests.set(state, request);
					}
				}
				const result = await request.promise;
				if (!this.isViewMounted) {
					return;
				}
				this.isSmsSending = false;
				if (result === null) {
					return;
				}
				this.wasSmsSent = result.error === null;
				this.smsSendError = result.error;
				this.smsResendAt = result.resendAt;
				this.restoreResendDeadline();
			},
			getSendError() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_SEND_ERROR');
			},
			resolveSmsSend(state, phoneRevision, response, error) {
				if (state !== null && (state.isCompleted() || state.getPhoneRevision() !== phoneRevision)) {
					return null;
				}
				const preserveSent = error !== null && main_core.Type.isArrayFilled(response?.errors) && response.errors.every(responseError => responseError?.code === 'SMS_TIMEOUT') && state?.wasSmsSent();
				const data = response?.data;
				const suppliedDeadline = state === null && !main_core.Type.isNumber(data?.smsResendAt) && main_core.Type.isNumber(data?.timeLeft) ? Date.now() / 1000 + data.timeLeft : intranet_phoneConfirmation.resolveResendAt(data?.smsResendAt, data?.timeLeft);
				const resendAt = error === null ? suppliedDeadline : suppliedDeadline ?? state?.getSmsResendAt() ?? this.smsResendAt;
				if (error === null) {
					state?.markSmsSent(resendAt);
				} else if (preserveSent) {
					state.setSmsResendAt(resendAt);
				} else {
					state?.setSmsResendAt(resendAt);
					state?.markSmsSendFailed(error);
				}
				return {
					error: preserveSent ? null : error,
					resendAt
				};
			},
			restoreResendDeadline() {
				const resendAt = this.confirmationState?.getSmsResendAt() ?? this.smsResendAt;
				this.countdown = main_core.Type.isNumber(resendAt) ? intranet_phoneConfirmation.getRemainingSecondsFromNow(resendAt) : 0;
				this.startCountdownTimer();
			},
			async resendSendSmsCode() {
				this.sendAnalytics('sms_repeat_click');
				await this.sendSmsCode();
			},
			startCountdownTimer() {
				clearInterval(this.countdownInterval);
				if (this.countdown <= 0) {
					return;
				}
				this.countdownInterval = setInterval(() => {
					this.countdown--;
					if (this.countdown < 0) {
						clearInterval(this.countdownInterval);
					}
				}, 1000);
			},
			onCodeChange(code) {
				this.code = code;
			},
			onCodeComplete(code) {
				this.code = code;
				this.handleCodeComplete(code);
			},
			showAlternativeMethods() {
				this.$emit('clear-errors');
				this.$emit('show-alternatives');
			},
			switchToCall() {
				this.$emit('switch-to-call');
			},
			sendAnalytics(event) {
				sendOtpAnalytics({
					event
				});
			}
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
	`
	};

	// @vue/component
	const Email = {
		components: {
			VerificationCode,
			Captcha,
			Headline: ui_system_typography_vue.Headline
		},
		props: {
			authUrl: {
				type: String,
				default: ''
			},
			captchaCode: {
				type: String,
				default: ''
			},
			errorMessage: {
				type: String,
				default: null
			},
			maskedUserAuthEmail: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isWaiting: false,
				code: '',
				isEmailBlockVisible: true,
				isCaptchaBlockVisible: false,
				countdown: null,
				countdownInterval: null
			};
		},
		computed: {
			emailMessage() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_EMAIL_SENDED', {
					'#EMAIL#': `<strong>${this.maskedUserAuthEmail}</strong>`
				});
			},
			isResendEmailAvailable() {
				return this.countdown && this.countdown <= 0;
			},
			isCountdownVisible() {
				return this.countdown && this.countdown > 0;
			}
		},
		mounted() {
			this.sendEmailCode();
			this.sendAnalytics('email_show');
		},
		beforeUnmount() {
			clearInterval(this.countdownInterval);
		},
		methods: {
			...useOtpCaptchaFlow({
				mainBlockVisibleKey: 'isEmailBlockVisible'
			}),
			onSubmitForm(event) {
				this.handleFormSubmit(event);
			},
			async sendEmailCode() {
				await Ajax.sendAuthEmail().then(response => {
					this.countdown = main_core.Type.isNumber(response.data?.timeLeft) ? response.data.timeLeft : 0;
					this.startCountdownTimer();
				}, response => {
					this.countdown = main_core.Type.isNumber(response.data?.timeLeft) ? response.data.timeLeft : 0;
					this.startCountdownTimer();
				}).catch(error => console.error(error));
			},
			async resendEmailCode() {
				this.sendAnalytics('email_repeat_click');
				await this.sendEmailCode();
			},
			startCountdownTimer() {
				clearInterval(this.countdownInterval);
				this.countdownInterval = setInterval(() => {
					this.countdown--;
					if (this.countdown < 0) {
						clearInterval(this.countdownInterval);
					}
				}, 1000);
			},
			onCodeChange(code) {
				this.code = code;
			},
			onCodeComplete(code) {
				this.code = code;
				this.handleCodeComplete(code);
			},
			showAlternativeMethods() {
				this.$emit('clear-errors');
				this.$emit('show-alternatives');
			},
			sendAnalytics(event) {
				sendOtpAnalytics({
					event
				});
			}
		},
		template: `
		<form ref="authForm" name="form_auth" method="post" target="_top" :action="authUrl">
			<input type="hidden" name="AUTH_FORM" value="Y"/>
			<input type="hidden" name="TYPE" value="OTP"/>
			<input type="hidden" name="OTP_AUTHENTICATION_METHOD" value="email"/>
			<input type="hidden" name="USER_OTP" :value="code"/>
			<input type="hidden" name="CURRENT_STEP" value="email"/>
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')"/>

			<div v-show="isEmailBlockVisible">
				<div @click="showAlternativeMethods" class="intranet-back-button">
					<i class="ui-icon-set --arrow-left-l intranet-back-button__arrow --smscode"></i>
				</div>
				<div class="intranet-island-otp-push-sms__wrapper">
					<Headline size='lg' class="intranet-form-title --padding">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONFIRM_LOGIN') }}
					</Headline>
					<span class="intranet-island-otp-push-sms__description">
						<div v-html="emailMessage"></div>
					</span>
					<VerificationCode
						:code="code"
						:isPhoneCode=true
						:error="errorMessage"
						@code-change="onCodeChange"
						@code-complete="onCodeComplete"
					></VerificationCode>
	
					<div class="intranet-island-otp-push-sms__resend">
						<span v-if="isResendEmailAvailable" class="intranet-island-otp-push__link" @click="resendEmailCode">
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_RESEND') }}
						</span>
						<span v-if="isCountdownVisible" class="intranet-island-otp-push-sms__countdown">
							{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_SMS_COUNTDOWN', {'#SEC#': this.countdown}) }}
						</span>
					</div>
	
					<button
						class="intranet-text-btn intranet-text-btn__reg ui-btn ui-btn-lg ui-btn-success --wide"
						type="submit"
						@click="onSubmitForm($event)"
					>
							<span class="intranet-text-btn__content-wrapper">
								{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONTINUE_BUTTON') }}
							</span>
						<span class="intranet-text-btn__spinner" v-show="isWaiting"></span>
					</button>
				</div>
			</div>

			<template v-if="captchaCode">
				<captcha
					v-show="isCaptchaBlockVisible"
					:captchaCode="captchaCode"
				></captcha>
			</template>
		</form>
	`
	};

	const CHARACTER_CHANGE = 'char-change';
	const VALUE_PASTE = 'value-paste';

	// @vue/component
	const AlphanumericInput = {
		props: {
			charValue: {
				type: String,
				default: ''
			},
			error: {
				type: String,
				default: ''
			},
			isFocused: {
				type: Boolean,
				default: false
			}
		},
		emits: [CHARACTER_CHANGE, VALUE_PASTE],
		data() {
			return {
				inputValue: this.charValue
			};
		},
		computed: {
			inputClass() {
				return `intranet-char-input${this.error ? ' --error' : ''}`;
			}
		},
		watch: {
			charValue(newValue) {
				this.inputValue = newValue;
			},
			isFocused(newValue) {
				if (newValue) {
					this.$nextTick(() => {
						this.$refs.input?.focus();
						this.$refs.input?.select();
					});
				}
			}
		},
		methods: {
			onInput(event) {
				const newValue = event.target.value;
				const lastChar = newValue.slice(-1);
				if (this.isValidCharacter(lastChar)) {
					this.inputValue = lastChar;
					this.$emit(CHARACTER_CHANGE, this.inputValue);
				}
			},
			onPaste(event) {
				event.preventDefault();
				const pastedValue = event.clipboardData.getData('text');
				this.$emit(VALUE_PASTE, pastedValue);
			},
			onKeyDown(event) {
				if (!this.isAllowedKey(event)) {
					event.preventDefault();
					return;
				}
				if (event.key === 'Backspace') {
					this.inputValue = '';
					this.$emit(CHARACTER_CHANGE, '');
				}
			},
			isValidCharacter(char) {
				return /^[\dA-Za-z]$/.test(char);
			},
			isAllowedKey(event) {
				const key = event.key;
				if (key === 'Backspace') {
					return true;
				}
				return this.isValidCharacter(key);
			},
			onClick() {
				this.$emit('click');
			}
		},
		template: `
		<input
			ref="input"
			type="text"
			:class="inputClass"
			:value="inputValue"
			maxlength="1"
			@input="onInput"
			@paste="onPaste"
			@keydown="onKeyDown"
			@click="onClick"
		/>
	`
	};

	const CODE_CHANGE = 'code-change';
	const CODE_COMPLETE = 'code-complete';

	// @vue/component
	const RecoveryCodeInput = {
		components: {
			AlphanumericInput
		},
		props: {
			code: {
				type: String,
				required: true
			},
			codeLength: {
				type: Number,
				default: 8
			},
			separatorPosition: {
				type: Number,
				default: 4
			},
			separator: {
				type: String,
				default: '-'
			},
			error: {
				type: String,
				default: ''
			}
		},
		emits: [CODE_CHANGE, CODE_COMPLETE],
		data() {
			return {
				codeArray: [],
				focusIndex: -1
			};
		},
		computed: {
			isCodeComplete() {
				return this.codeArray.length === this.codeLength && this.codeArray.every(char => char !== '');
			}
		},
		watch: {
			code(newValue) {
				this.fillCodeArrayFromCode(newValue);
			}
		},
		created() {
			this.fillCodeArrayFromCode(this.code);
		},
		mounted() {
			this.focusIndex = 0;
		},
		methods: {
			fillCodeArrayFromCode(code) {
				const cleanCode = code.replace(this.separator, '');
				for (let i = 0; i < this.codeLength; i++) {
					this.codeArray[i] = cleanCode.length > i ? cleanCode[i] : '';
				}
			},
			onCharacterChange(changedIndex, newValue) {
				this.updateCodeCharacter(changedIndex, newValue);
				if (newValue === '') {
					this.focusPreviousInput(changedIndex);
				} else {
					this.focusNextInput(changedIndex);
				}
				const formattedCode = this.getFormattedCode();
				this.$emit(CODE_CHANGE, formattedCode);
				if (this.isCodeComplete) {
					this.$emit(CODE_COMPLETE, formattedCode);
				}
			},
			updateCodeCharacter(changedIndex, newValue) {
				if (changedIndex >= 0 && changedIndex < this.codeArray.length) {
					this.codeArray[changedIndex] = newValue.toLowerCase();
				}
			},
			focusPreviousInput(changedIndex) {
				const previousIndex = changedIndex - 1;
				if (previousIndex >= 0) {
					this.focusIndex = previousIndex;
				}
			},
			focusNextInput(changedIndex) {
				const nextIndex = changedIndex + 1;
				if (nextIndex < this.codeLength) {
					this.focusIndex = nextIndex;
				}
			},
			getFormattedCode() {
				const code = this.codeArray.join('');
				if (code.length > this.separatorPosition) {
					return code.slice(0, Math.max(0, this.separatorPosition)) + this.separator + code.slice(Math.max(0, this.separatorPosition));
				}
				return code;
			},
			onPaste(pastedValue) {
				const cleanValue = pastedValue.replaceAll(/[^\dA-Za-z]/g, '').toLowerCase();
				if (this.isValidRecoveryCode(cleanValue)) {
					this.fillCodeArrayFromCode(cleanValue);
				} else if (this.isSingleCharacter(pastedValue) && this.focusIndex >= 0) {
					this.codeArray[this.focusIndex] = pastedValue.toLowerCase();
				}
				const formattedCode = this.getFormattedCode();
				this.$emit(CODE_CHANGE, formattedCode);
				if (this.isCodeComplete) {
					this.$emit(CODE_COMPLETE, formattedCode);
				}
			},
			isValidRecoveryCode(someCode) {
				const codeRegExp = new RegExp(`^[a-zA-Z0-9]{${this.codeLength}}$`);
				return codeRegExp.test(someCode);
			},
			isSingleCharacter(someValue) {
				return /^[\dA-Za-z]$/.test(someValue);
			},
			onClick(inputIndex) {
				this.focusIndex = inputIndex;
			}
		},
		template: `
		<div class="intranet-verification-code --recovery-codes">
			<alphanumeric-input
				v-for="charPos in codeLength"
				class="intranet-verification-code__char"
				:key="charPos"
				:is-focused="focusIndex === (charPos - 1)"
				:error="error"
				:char-value="codeArray[charPos - 1] ?? ''"
				@value-paste="onPaste"
				@click="onClick(charPos - 1)"
				@char-change="onCharacterChange(charPos - 1, $event)"
			/>
		</div>
	`
	};

	// @vue/component
	const RecoveryCodes = {
		components: {
			RecoveryCodeInput,
			Captcha,
			Headline: ui_system_typography_vue.Headline
		},
		props: {
			rootNode: {
				type: HTMLElement,
				default: null
			},
			authUrl: {
				type: String,
				required: true
			},
			captchaCode: {
				type: String,
				default: ''
			},
			recoveryCodesHelpLink: {
				type: String,
				default: ''
			},
			errorMessage: {
				type: String,
				default: null
			}
		},
		data() {
			return {
				isWaiting: false,
				recoveryCode: '',
				isRecoveryCodeBlockVisible: true,
				isCaptchaBlockVisible: false
			};
		},
		mounted() {
			BX.UI.Hint.init(this.rootNode);
			sendOtpAnalytics({
				event: 'form_code_show'
			});
		},
		methods: {
			...useOtpCaptchaFlow({
				mainBlockVisibleKey: 'isRecoveryCodeBlockVisible'
			}),
			onSubmitForm(event) {
				this.handleFormSubmit(event);
			},
			onRecoveryCodeChange(code) {
				this.recoveryCode = code;
			},
			onRecoveryCodeComplete(code) {
				this.recoveryCode = code;
				this.handleCodeComplete(code);
			},
			showAlternativeMethods() {
				this.$emit('clear-errors');
				this.$emit('show-alternatives');
			}
		},
		template: `
		<form ref="authForm" name="form_auth" method="post" target="_top" :action="authUrl">
			<input type="hidden" name="AUTH_FORM" value="Y" />
			<input type="hidden" name="TYPE" value="OTP"/>
			<input type="hidden" name="OTP_AUTHENTICATION_METHOD" value="recoveryCodes"/>
			<input type="hidden" name="USER_OTP" :value="recoveryCode"/>
			<input type="hidden" name="CURRENT_STEP" value="recoveryCodes"/>
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')"/>

			<div v-show="isRecoveryCodeBlockVisible">
				<div @click="showAlternativeMethods" class="intranet-back-button">
					<i class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
				</div>
				<div  class="intranet-island-otp-push-recovery-codes__wrapper">
					<Headline size='lg' class="intranet-form-title --padding">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONFIRM_LOGIN') }}
					</Headline>
					<span class="intranet-island-otp-push-recovery-codes__description">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_INPUT_RECOVERY_CODE') }}
					</span>
					<a class="intranet-island-otp-push__link --underline" :href="recoveryCodesHelpLink" target="_blank">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MORE') }}
					</a>
					<RecoveryCodeInput 
						:code="recoveryCode"
						:error="errorMessage"
						@code-change="onRecoveryCodeChange"
						@code-complete="onRecoveryCodeComplete"
					></RecoveryCodeInput>
					<div class="intranet-otp-error-block" v-html="errorMessage"></div>

					<button
						class="intranet-text-btn intranet-text-btn__reg ui-btn ui-btn-lg ui-btn-success --wide"
						type="submit"
						@click="onSubmitForm($event)"
					>
							<span class="intranet-text-btn__content-wrapper">
								{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONTINUE_BUTTON') }}
							</span>
						<span class="intranet-text-btn__spinner" v-show="isWaiting"></span>
					</button>
				</div>
			</div>	

			<template v-if="captchaCode">
				<captcha
					v-show="isCaptchaBlockVisible"
					:captchaCode="captchaCode"
				></captcha>
			</template>
		</form>
	`
	};

	const useRecoverAccessStore = ui_vue3_pinia.defineStore('recoverAccess', {
		state: () => ({
			isRequesting: false,
			isRequestSent: false,
			canSendRequest: true,
			requestTimestamp: null
		}),
		actions: {
			setRequesting(value) {
				this.isRequesting = value;
			},
			setRequestSent(timestamp = Date.now()) {
				this.isRequestSent = true;
				this.canSendRequest = false;
				this.requestTimestamp = timestamp;
			},
			clearRequestSent() {
				this.isRequestSent = false;
				this.requestTimestamp = null;
			},
			setCanSendRequest(value) {
				this.canSendRequest = value;
			},
			resetState() {
				this.isRequesting = false;
				this.isRequestSent = false;
				this.canSendRequest = true;
				this.requestTimestamp = null;
			}
		}
	});

	// @vue/component
	const RecoverAccess = {
		components: {
			Headline: ui_system_typography_vue.Headline,
			UIButton: ui_vue3_components_button.Button
		},
		setup() {
			const store = useRecoverAccessStore();
			return {
				store,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonState: ui_vue3_components_button.ButtonState,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		props: {
			isAlternativeMethodsAvailable: {
				type: Boolean,
				default: false
			},
			canSendRequestRecoverAccess: {
				type: Boolean,
				default: true
			}
		},
		computed: {
			isRequesting() {
				return this.store.isRequesting;
			},
			isRequestSent() {
				return this.store.isRequestSent;
			},
			canSendRequest() {
				return this.store.canSendRequest;
			}
		},
		mounted() {
			sendOtpAnalytics({
				event: 'restore_access_show'
			});
			this.store.setCanSendRequest(this.canSendRequestRecoverAccess);
			this.loadStatus();
		},
		methods: {
			showAlternatives() {
				if (this.isAlternativeMethodsAvailable) {
					this.$emit('show-alternatives');
				} else {
					this.$emit('back-to-push');
				}
			},
			loadStatus() {
				Ajax.getRequestRecoverAccessStatus().then(response => {
					const status = response?.data ?? {};
					this.store.setCanSendRequest(status.canSend === true);
					if (status.isSent === true) {
						this.store.setRequestSent();
					} else {
						this.store.clearRequestSent();
					}
				}).catch(() => {
					this.store.setCanSendRequest(this.canSendRequestRecoverAccess);
				});
			},
			requestAccess() {
				this.store.setRequesting(true);
				Ajax.sendRequestRecoverAccess().then(() => {
					this.store.setRequestSent();
					this.store.setRequesting(false);
				}).catch(() => {
					this.store.setRequesting(false);
				});
				sendOtpAnalytics({
					event: 'click_admin_restore_access'
				});
			},
			resetSessionAndReload() {
				this.store.setRequesting(true);
				sendOtpAnalytics({
					event: 'click_reload_after_restore_access'
				});
				Ajax.resetOtpSession().then(() => {
					location.reload();
				}).catch(() => {
					location.reload();
				});
			}
		},
		template: `
		<div @click="showAlternatives" class="intranet-back-button">
			<i class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
		</div>
		<div class="intranet-island-otp-recover-access__wrapper">
			<template v-if="isRequestSent || !canSendRequest">
				<div class="intranet-island-otp-recover-access__icon --request-sent"></div>
				<Headline size='lg' class="intranet-form-title">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_REQUEST_SENT_TITLE') }}
				</Headline>
				<div class="intranet-island-otp-recover-access__description --width">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_REQUEST_SENT_DESCRIPTION') }}
				</div>
				<UIButton
					:text="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_REQUEST_SENT_BUTTON')"
					:size="ButtonSize.EXTRA_LARGE"
					:style="AirButtonStyle.FILLED"
					:leftIcon="Outline.REFRESH"
					:state="isRequesting ? ButtonState.WAITING : ButtonState.ACTIVE"
					:wide="true"
					@click="resetSessionAndReload"
				/>
			</template>
			<template v-else>
				<div class="intranet-island-otp-recover-access__icon --request"></div>
				<Headline size='lg' class="intranet-form-title">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_REQUEST_TITLE') }}
				</Headline>
				<div class="intranet-island-otp-recover-access__description --width">
					{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_REQUEST_DESCRIPTION') }}
				</div>
				<UIButton
					:text="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_RECOVER_ACCESS_REQUEST_BUTTON')"
					:size="ButtonSize.EXTRA_LARGE"
					:style="AirButtonStyle.FILLED"
					:state="isRequesting ? ButtonState.WAITING : ButtonState.ACTIVE"
					:wide="true"
					@click="requestAccess"
				/>
			</template>
		</div>
	`
	};

	const ApplicationOfflineCode = {
		components: {
			Captcha,
			Headline: ui_system_typography_vue.Headline,
			VerificationCode
		},
		props: {
			authUrl: {
				type: String,
				required: true
			},
			errorMessage: {
				type: String,
				default: null
			},
			captchaCode: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isWaiting: false,
				isCaptchaBlockVisible: false,
				isMainBlockVisible: true,
				code: ''
			};
		},
		methods: {
			...useOtpCaptchaFlow({
				mainBlockVisibleKey: 'isMainBlockVisible'
			}),
			onSubmitForm(event) {
				this.handleFormSubmit(event);
			},
			onCodeChange(code) {
				this.code = code;
			},
			onCodeComplete(code) {
				this.code = code;
				this.handleCodeComplete(code);
			},
			showAlternativeMethods() {
				this.$emit('clear-errors');
				this.$emit('show-alternatives');
			},
			getStep3Text() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_APPLICATION_OFFLINE_CODE_STEP_3', {
					'#MORE_ICON#': "<div class='intranet-island-otp-offline-code__icon-more'><i class='ui-icon-set --more-l'></i></div>"
				});
			}
		},
		template: `
		<form ref="authForm" name="form_auth" method="post" target="_top" :action="authUrl">
			<input type="hidden" name="AUTH_FORM" value="Y" />
			<input type="hidden" name="TYPE" value="OTP" />
			<input type="hidden" name="OTP_AUTHENTICATION_METHOD" value="applicationOfflineCode" />
			<input type="hidden" name="USER_OTP" :value="code"/>
			<input type="hidden" name="CURRENT_STEP" value="applicationOfflineCode"/>
			<input type="hidden" name="sessid" :value="this.$Bitrix.Loc.getMessage('bitrix_sessid')"/>

			<div v-show="isMainBlockVisible">
				<div @click="showAlternativeMethods" class="intranet-back-button">
					<i class="ui-icon-set --arrow-left-l intranet-back-button__arrow"></i>
				</div>
				<div class="intranet-island-otp-push-offline__wrapper">
					<Headline size='lg' class="intranet-form-title">
						{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONFIRM_LOGIN') }}
					</Headline>
					<div class="intranet-island-otp-offline-code__main-content">
						<div class="intranet-island-otp-offline-code__description">
							<div class="intranet-island-otp-offline-code__steps">
								<div class="intranet-island-otp-offline-code__step">
									<div class="intranet-island-otp-offline-code-step__number">
										1
									</div>
									<div class="intranet-island-otp-offline-code-step__title">
										{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_APPLICATION_OFFLINE_CODE_STEP_1') }}
									</div>
								</div>
								<div class="intranet-island-otp-offline-code__step">
									<div class="intranet-island-otp-offline-code-step__number">
										2
									</div>
									<div class="intranet-island-otp-offline-code-step__title">
										{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_APPLICATION_OFFLINE_CODE_STEP_2') }}
									</div>
								</div>
								<div class="intranet-island-otp-offline-code__step">
									<div class="intranet-island-otp-offline-code-step__number">
										3
									</div>
									<div v-html="getStep3Text()" class="intranet-island-otp-offline-code-step__title"></div>
								</div>
							</div>
							<VerificationCode
								:code="code"
								:label="this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_APPLICATION_OFFLINE_CODE_INPUT_LABEL')"
								:isPhoneCode=true
								:enableSpacing=false
								:error="errorMessage"
								@code-change="onCodeChange"
								@code-complete="onCodeComplete"
							></VerificationCode>
						</div>
						<div class='intranet-island-otp-push__arrow --offline-code'></div>
						<div class="intranet-island-otp-offline-code__mobile"></div>
						<div class="intranet-island-otp-offline-code__button-wrapper">
							<button
								class="intranet-text-btn intranet-text-btn__reg ui-btn ui-btn-lg ui-btn-success --wide"
								type="submit"
								@click="onSubmitForm($event)"
							>
								<span class="intranet-text-btn__content-wrapper">
									{{ this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CONTINUE_BUTTON') }}
								</span>
								<span class="intranet-text-btn__spinner" v-show="isWaiting"></span>
							</button>
						</div>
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
	`
	};

	/**
	 * The extension of the call screen never arrived. The page of the second factor comes by POST, so a
	 * reload asks the user to resend the form: the step itself has to carry every way out of the channel.
	 * Its phrases belong to the otp-auth extension, because the lang of the call screen is exactly what
	 * failed to load.
	 */
	// @vue/component
	const PhoneCallUnavailable = {
		props: {
			canLoginBySms: {
				type: Boolean,
				default: false
			},
			isScreenRetryWaiting: {
				type: Boolean,
				default: false
			}
		},
		emits: ['retry-screen', 'switch-to-sms', 'show-alternatives'],
		methods: {
			retryScreen() {
				this.$emit('retry-screen');
			},
			switchToSms() {
				this.$emit('switch-to-sms');
			},
			showAlternatives() {
				this.$emit('show-alternatives');
			}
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
	`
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
		Failed: 'failed'
	});
	const screenByFailureCode = Object.freeze({
		rate_limited: Screen.RateLimited,
		unavailable: Screen.Unavailable,
		delivery_failed: Screen.DeliveryFailed,
		not_found: Screen.Expired,
		forbidden: Screen.Expired,
		unknown: Screen.Failed
	});
	const failureCodesShownOverAttempt = new Set(['rate_limited', 'unavailable', 'delivery_failed', 'unknown']);
	const screenByAttemptStatus = Object.freeze({
		confirmed: Screen.Confirmed,
		declined: Screen.Declined,
		expired: Screen.Expired,
		cancelled: Screen.Expired
	});
	const statusMessageByScreen = Object.freeze({
		[Screen.Starting]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_STARTING',
		[Screen.Waiting]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_WAITING',
		[Screen.Confirmed]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_CONFIRMED',
		[Screen.Declined]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_DECLINED',
		[Screen.Expired]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_EXPIRED',
		[Screen.Restored]: 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_STATUS_RESTORED'
	});
	const resendableScreens = new Set([Screen.Waiting, Screen.Declined, Screen.Expired, Screen.Restored, Screen.RateLimited, Screen.DeliveryFailed, Screen.Failed]);
	const getCurrentUnixSeconds = () => Math.floor(Date.now() / 1000);
	const formatRemainingTime = seconds => {
		const minutes = Math.floor(seconds / 60);
		const restSeconds = String(seconds % 60).padStart(2, '0');
		return `${minutes}:${restSeconds}`;
	};

	// @vue/component
	const MessengerConfirm = {
		name: 'IntranetLoginOtpAuthMessengerConfirm',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			Captcha,
			Headline: ui_system_typography_vue.Headline,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			errorMessage: {
				type: String,
				default: ''
			},
			authUrl: {
				type: String,
				default: ''
			},
			captchaCode: {
				type: String,
				default: ''
			},
			messengerConfirmState: {
				/** @type MessengerConfirmState */
				type: Object,
				required: true
			},
			pushOtpConfig: {
				type: Object,
				default: null
			}
		},
		emits: ['resend-messenger-confirm', 'show-alternatives'],
		setup() {
			return {
				AlertDesign: ui_system_alert.AlertDesign,
				Outline: ui_iconSet_api_vue.Outline,
				Screen
			};
		},
		data() {
			return {
				nowSeconds: getCurrentUnixSeconds(),
				isMainBlockVisible: true,
				isCaptchaBlockVisible: false
			};
		},
		computed: {
			attempt() {
				return this.messengerConfirmState.attempt ?? null;
			},
			failure() {
				return this.messengerConfirmState.failure ?? null;
			},
			isFailureOverAttempt() {
				return Boolean(this.failure?.isAttemptKept) && failureCodesShownOverAttempt.has(this.failure.code);
			},
			screen() {
				if (this.failure && !this.isFailureOverAttempt) {
					return screenByFailureCode[this.failure.code] ?? Screen.Expired;
				}
				if (!this.attempt) {
					return this.messengerConfirmState.isRestored ? Screen.Restored : Screen.Starting;
				}
				if (this.attempt.status === 'pending') {
					return this.nowSeconds < this.attempt.expiresAt ? Screen.Waiting : Screen.Expired;
				}
				return screenByAttemptStatus[this.attempt.status] ?? Screen.Expired;
			},
			isPending() {
				return this.screen === Screen.Starting || this.screen === Screen.Waiting;
			},
			resendAvailableAt() {
				return this.failure?.resendAvailableAt ?? this.attempt?.resendAvailableAt ?? 0;
			},
			isResendVisible() {
				return resendableScreens.has(this.screen) && this.nowSeconds >= this.resendAvailableAt;
			},
			timerMessage() {
				if (this.screen === Screen.Waiting) {
					return this.formatTimer('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_TIMER', this.attempt.expiresAt);
				}
				return '';
			},
			resendTimerMessage() {
				if (this.screen === Screen.Waiting || !resendableScreens.has(this.screen) || this.isResendVisible) {
					return '';
				}
				return this.formatTimer('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_RESEND_TIMER', this.resendAvailableAt);
			},
			statusMessage() {
				const messageId = statusMessageByScreen[this.screen];
				return messageId ? this.$Bitrix.Loc.getMessage(messageId) : '';
			},
			resendAnnouncement() {
				if (this.screen === Screen.Waiting || !this.isResendVisible) {
					return '';
				}
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_RESEND');
			},
			failureMessage() {
				if (!this.failure || this.isFailureOverAttempt && this.screen !== Screen.Waiting) {
					return '';
				}
				if (this.failure.code === 'unavailable') {
					return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_UNAVAILABLE');
				}
				if (this.failure.code === 'unknown') {
					return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_ERROR');
				}
				if (this.failure.code === 'rate_limited' || this.failure.code === 'delivery_failed') {
					return this.failure.message ?? '';
				}
				return '';
			},
			addressMessage() {
				return this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_MESSENGER_CONFIRM_ADDRESS', {
					'#ADDRESS#': window.location.host
				});
			},
			backButtonLabel() {
				return this.$Bitrix.Loc.getMessage(this.pushOtpConfig ? 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_BACK' : 'INTRANET_AUTH_OTP_MESSENGER_CONFIRM_BACK_TO_CODE');
			}
		},
		created() {
			this.clockIntervalId = setInterval(() => {
				this.nowSeconds = getCurrentUnixSeconds();
			}, 1000);
		},
		mounted() {
			this.loader = new main_loader.Loader({
				target: this.$refs.loader,
				size: 48,
				mode: 'inline'
			});
			this.loader.show();
		},
		beforeUnmount() {
			clearInterval(this.clockIntervalId);
			this.loader.destroy();
		},
		methods: {
			...useOtpCaptchaFlow(),
			formatTimer(messageId, deadline) {
				const remainingSeconds = Math.max(0, deadline - this.nowSeconds);
				return this.$Bitrix.Loc.getMessage(messageId, {
					'#TIME#': formatRemainingTime(remainingSeconds)
				});
			},
			resend() {
				if (this.$refs.resendBlock?.contains(document.activeElement)) {
					this.focusTitle();
				}
				this.$emit('resend-messenger-confirm');
			},
			showAlternatives() {
				this.$emit('show-alternatives');
			},
			focusTitle() {
				this.$refs.title.$el.focus();
			}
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
	`
	};

	const PHONE_CALL_EXTENSION = 'intranet.login.otp-auth.phone-call';

	/**
	 * The call screen carries the QR generator and its own design system dependencies, and it is
	 * reachable only after the user asks for the phone channel, so the login page never loads it upfront.
	 * The loader of the platform deduplicates a request by the extension name, so nothing is cached here.
	 */
	const loadPhoneCallScreen = () => main_core.Runtime.loadExtension(PHONE_CALL_EXTENSION);

	// Holds the place of the call screen while its extension travels, so the card is never blank.
	const createPhoneCallScreenFallback = (messageId, role) => ({
		computed: {
			message() {
				return this.$Bitrix.Loc.getMessage(messageId);
			}
		},
		template: `
		<div
			class="intranet-otp-phone-call-fallback"
			role="${role}"
			data-testid="bx-intranet-2fa-phone-call-fallback"
		>{{ message }}</div>
	`
	});

	// @vue/component
	const Main = {
		components: {
			LegacyOtp,
			PushOtp,
			AlternativeMethods,
			ApplicationOfflineCode,
			Sms,
			PhoneCall: ui_vue3.defineAsyncComponent({
				loader: async () => (await loadPhoneCallScreen()).PhoneCall,
				loadingComponent: createPhoneCallScreenFallback('INTRANET_AUTH_OTP_CALL_STATUS_STARTING', 'status'),
				errorComponent: createPhoneCallScreenFallback('INTRANET_AUTH_OTP_CALL_ERROR', 'alert')
			}),
			PhoneCallUnavailable,
			Email,
			RecoveryCodes,
			RecoverAccess,
			Captcha,
			MessengerConfirm
		},
		props: {
			rootNode: {
				type: HTMLElement,
				default: null
			},
			pushOtpConfig: {
				type: Object,
				default: null
			},
			authUrl: {
				type: String,
				default: ''
			},
			authOtpHelpLink: {
				type: String,
				default: ''
			},
			helpButtonConfigByStep: {
				type: Object,
				default: () => ({})
			},
			authLoginUrl: {
				type: String,
				default: ''
			},
			backButtonLabel: {
				type: String,
				default: ''
			},
			rememberOtp: {
				type: Boolean,
				default: false
			},
			captchaCode: {
				type: String,
				default: ''
			},
			notShowLinks: {
				type: Boolean,
				default: false
			},
			canLoginBySms: {
				type: Boolean,
				default: false
			},
			canLoginByEmail: {
				type: Boolean,
				default: false
			},
			canLoginByCall: {
				type: Boolean,
				default: false
			},
			isRecoveryCodesEnabled: {
				type: Boolean,
				default: false
			},
			isDeviceConnectSkipped: {
				type: Boolean,
				default: false
			},
			maskedUserAuthPhoneNumber: {
				type: String,
				default: ''
			},
			maskedUserAuthEmail: {
				type: String,
				default: ''
			},
			recoveryCodesHelpLink: {
				type: String,
				default: ''
			},
			userDevice: {
				type: Object,
				default: null
			},
			userData: {
				type: Object,
				default: null
			},
			accountChangeUrl: {
				type: String,
				default: ''
			},
			currentStep: {
				type: String,
				default: ''
			},
			smsSendState: {
				type: Object,
				default: null
			},
			showPushOtpFailureDetails: {
				type: Boolean,
				default: false
			},
			canUseMessengerConfirm: {
				type: Boolean,
				default: false
			},
			errorMessageText: {
				type: String,
				default: null
			},
			canSendRequestRecoverAccess: {
				type: Boolean,
				default: true
			},
			userId: {
				type: Number,
				default: 0
			},
			callApi: {
				type: Object,
				default: null
			},
			createCallCoordinator: {
				type: Function,
				default: null
			},
			loginFinisher: {
				type: Function,
				default: null
			}
		},
		setup() {
			const pushOtpStore = usePushOtpStore();
			return {
				pushOtpStore
			};
		},
		data() {
			const currentStep = this.resolveInitialStep();
			// A raw instance: reactivity would break the private fields of the state class.
			const confirmationState = ui_vue3.markRaw(new intranet_phoneConfirmation.PhoneConfirmationState());
			const snapshot = this.smsSendState;
			if (main_core.Type.isPlainObject(snapshot) && ['sent', 'failed'].includes(snapshot.outcome) && (main_core.Type.isNull(snapshot.resendAt) || main_core.Type.isInteger(snapshot.resendAt) && snapshot.resendAt >= 0)) {
				if (snapshot.outcome === 'sent') {
					confirmationState.markSmsSent(snapshot.resendAt);
				} else {
					confirmationState.setSmsResendAt(snapshot.resendAt);
					confirmationState.markSmsSendFailed(main_core.Loc.getMessage('INTRANET_AUTH_OTP_SMS_SEND_ERROR'));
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
					isSending: false
				}
			};
		},
		computed: {
			currentComponent() {
				if (this.currentAuthStep === 'phoneCall' && this.isPhoneCallScreenBroken) {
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
					messengerConfirm: 'MessengerConfirm'
				};
				return components[this.currentAuthStep] || 'LegacyOtp';
			},
			currentErrorMessage() {
				return this.currentAuthStep === 'phoneCall' ? this.callErrorMessage : this.errorMessage;
			},
			// The call screen answers the captcha of its own scenario, every other step answers the page one.
			currentCaptchaCode() {
				return this.currentAuthStep === 'phoneCall' ? this.callCaptchaSid : this.captchaSid;
			},
			// A channel that has already reported itself unavailable is no longer offered as a way in.
			isCallChannelAvailable() {
				return this.canLoginByCall && !this.isCallChannelUnavailable;
			},
			isAlternativeMethodsAvailable() {
				return this.canLoginBySms || this.isCallChannelAvailable || this.canLoginByEmail || this.isRecoveryCodesEnabled || this.canUseMessengerConfirm;
			},
			isMobileDevice() {
				return main_core.Browser.isMobile();
			},
			currentHelpButtonConfig() {
				const helpButtonConfig = this.helpButtonConfigByStep?.[this.currentAuthStep];
				if (!helpButtonConfig) {
					return null;
				}
				if (helpButtonConfig.articleId) {
					return helpButtonConfig;
				}
				return null;
			},
			backToLoginUrl() {
				return this.accountChangeUrl || this.authLoginUrl;
			},
			isBackToLoginVisible() {
				return !this.notShowLinks && main_core.Type.isStringFilled(this.backToLoginUrl);
			}
		},
		watch: {
			currentAuthStep(step, previousStep) {
				if (step === 'phoneCall') {
					this.pullClient?.stop();
				} else if (previousStep === 'phoneCall') {
					this.startPushOtpPull();
				}
			}
		},
		created() {
			configureOtpAnalytics({
				userId: this.userId
			});
			this.initConfirmationCall();
			this.messengerConfirmRuntime = null;
			this.messengerConfirmStart = null;
			this.messengerConfirmOpenedFrom = null;
		},
		mounted() {
			if (this.pushOtpConfig) {
				const cooldownSeconds = this.pushOtpStore.getCooldownSeconds(this.pushOtpConfig);
				this.pushOtpStore.initCooldown(cooldownSeconds);
				this.initPushOtpSubscription();
			}
		},
		beforeUnmount() {
			this.pushOtpStore.stopCooldown();
			this.callRuntime?.release();
			this.messengerConfirmRuntime?.cancel();
		},
		methods: {
			resolveInitialStep() {
				const isMessengerConfirmRestored = this.currentStep === 'messengerConfirm';
				if (isMessengerConfirmRestored && this.canUseMessengerConfirm) {
					return 'messengerConfirm';
				}
				if (!this.pushOtpConfig) {
					return 'legacy';
				}
				return this.currentStep && !isMessengerConfirmRestored ? this.currentStep : 'push';
			},
			onSubmitForm() {
				this.isWaiting = true;
				if (this.currentAuthStep === 'sms') {
					this.callRuntime?.confirmBySms();
				}
			},
			onShowAlternatives() {
				const isLeavingMessengerConfirm = this.currentAuthStep === 'messengerConfirm';
				if (isLeavingMessengerConfirm) {
					this.messengerConfirmRuntime?.cancel();
				}
				this.showFactorOutsidePhoneChannel(this.pushOtpConfig ? 'alternative' : 'legacy');
				if (isLeavingMessengerConfirm) {
					this.returnFocusFromMessengerConfirm(this.currentAuthStep);
				}
			},
			onShowMessengerConfirm() {
				this.messengerConfirmOpenedFrom = this.currentAuthStep;
				Object.assign(this.messengerConfirmState, {
					attempt: null,
					failure: null,
					isRestored: false
				});
				this.showFactorOutsidePhoneChannel('messengerConfirm');
				this.startMessengerConfirm();
				this.$nextTick(() => this.$refs.authComponent?.focusTitle?.());
			},
			returnFocusFromMessengerConfirm(targetStep) {
				this.$nextTick(() => {
					const isFocusLost = !document.activeElement || document.activeElement === document.body;
					if (this.messengerConfirmOpenedFrom === targetStep || isFocusLost) {
						this.$refs.authComponent?.focusMessengerConfirmEntry?.();
					}
				});
			},
			onResendMessengerConfirm() {
				this.startMessengerConfirm();
			},
			async startMessengerConfirm() {
				const start = this.getMessengerConfirmRuntime().start();
				this.messengerConfirmStart = start;
				this.messengerConfirmState.isSending = true;
				try {
					await start;
				} finally {
					if (this.messengerConfirmStart === start) {
						this.messengerConfirmState.isSending = false;
					}
				}
			},
			getMessengerConfirmRuntime() {
				if (this.messengerConfirmRuntime === null) {
					this.messengerConfirmRuntime = new intranet_login_otpAuth_messengerConfirm.MessengerConfirmRuntime({
						events: {
							onAttempt: attempt => {
								this.messengerConfirmState.attempt = attempt;
								this.messengerConfirmState.failure = null;
							},
							onFailure: status => {
								this.messengerConfirmState.attempt = {
									...this.messengerConfirmState.attempt,
									status
								};
							},
							onError: error => {
								this.messengerConfirmState.failure = error;
							},
							onConfirmed: code => this.completeMessengerConfirm(code)
						}
					});
				}
				return this.messengerConfirmRuntime;
			},
			completeMessengerConfirm(code) {
				this.messengerConfirmState.attempt = {
					...this.messengerConfirmState.attempt,
					status: 'confirmed'
				};
				this.messengerConfirmState.failure = null;
				if (this.currentAuthStep === 'messengerConfirm') {
					this.submitMessengerConfirmCode(code);
					return;
				}
				this.showFactorOutsidePhoneChannel('messengerConfirm');
				this.$nextTick(() => this.submitMessengerConfirmCode(code));
			},
			submitMessengerConfirmCode(code) {
				const component = this.$refs.authComponent;
				const form = component?.$refs?.authForm;
				if (!form?.USER_OTP) {
					return;
				}
				form.USER_OTP.value = code;
				if (this.captchaCode && component?.showCaptcha) {
					component.showCaptcha();
					return;
				}
				form.submit();
			},
			/**
			 * The phone channel chosen from the factor list is a new decision of the user: an attempt that
			 * has ended no longer holds the call screen on its retry, so the screen asks for a new one.
			 */
			onShowSms() {
				if (!this.canLoginByCall) {
					this.currentAuthStep = 'sms';
					return;
				}
				this.requestPhoneCallScreen();
				if (this.callRuntime?.chooseCall() === false) {
					this.awaitNewCallAttempt();
				}
				this.currentAuthStep = 'phoneCall';
			},
			onRetryPhoneCallScreen() {
				this.requestPhoneCallScreen();
			},
			/**
			 * A failed load reaches the step as a state of its own with the ways out of the phone
			 * channel, instead of a text the user cannot act on.
			 */
			requestPhoneCallScreen(load = loadPhoneCallScreen) {
				if (this.isPhoneCallScreenLoading) {
					return Promise.resolve();
				}
				this.isPhoneCallScreenLoading = true;
				return load().then(() => {
					this.isPhoneCallScreenBroken = false;
				}, () => {
					this.isPhoneCallScreenBroken = true;
				}).finally(() => {
					this.isPhoneCallScreenLoading = false;
				});
			},
			onSwitchToSms() {
				this.currentAuthStep = 'sms';
				this.callRuntime?.switchToSms();
			},
			/**
			 * The call screen asks the runtime for its attempt as soon as it is shown: a live attempt goes on
			 * with its number and countdown, an ended one keeps its retry, so the switch never pays for a call.
			 */
			onSwitchToCall() {
				this.requestPhoneCallScreen();
				this.currentAuthStep = 'phoneCall';
				this.callRuntime?.switchToCall();
			},
			onShowEmail() {
				this.showFactorOutsidePhoneChannel('email');
			},
			onShowRecoveryCodes() {
				this.showFactorOutsidePhoneChannel('recoveryCodes');
			},
			onShowRecoverAccess() {
				this.showFactorOutsidePhoneChannel('recoverAccess');
			},
			/**
			 * Every step outside the phone channel gives the call resources back, the screen of choice
			 * included: a return to the call screen resumes the same attempt instead of asking for a new
			 * service number. The captcha of the released attempt goes with it, so a later return to the
			 * call screen never shows a picture whose sid is already spent. The sms step is the only
			 * exception and keeps both the attempt and its captcha alive.
			 */
			showFactorOutsidePhoneChannel(step) {
				this.currentAuthStep = step;
				this.callCaptchaWord = '';
				this.isCallCaptchaVisible = false;
				this.callRuntime?.release();
			},
			onApplicationOfflineCode() {
				this.showFactorOutsidePhoneChannel('applicationOfflineCode');
			},
			onBackToPush() {
				this.showFactorOutsidePhoneChannel('push');
			},
			onBackToLegacy() {
				this.showFactorOutsidePhoneChannel('legacy');
			},
			onClearErrors() {
				this.errorMessage = '';
			},
			initConfirmationCall() {
				if (this.canLoginByCall === false || this.confirmationState === null) {
					return;
				}

				// A raw instance: reactivity would break the private fields of the runtime.
				this.callRuntime = ui_vue3.markRaw(new ConfirmationCallRuntime({
					state: this.confirmationState,
					api: this.callApi,
					createCoordinator: this.createCallCoordinator,
					resolveCompletion: () => this.resolveCallCompletion()
				}));
				this.callRuntime.setEvents({
					onAttempt: attempt => this.onCallAttempt(attempt),
					onFailure: status => this.onCallFailure(status),
					onRenewal: () => this.awaitNewCallAttempt(),
					onCompletionPending: () => this.onCallCompletionPending(),
					onCaptchaDemand: captchaSid => this.onCallCaptchaDemand(captchaSid),
					onConfirmed: () => this.finishLogin()
				});
			},
			onRequestCall() {
				this.callRuntime?.ensureStarted();
			},
			onRetryCall() {
				if (this.callRuntime === null || this.isCallRetryWaiting) {
					return Promise.resolve();
				}
				this.isCallRetryWaiting = true;
				this.awaitNewCallAttempt();
				return this.callRuntime.start().finally(() => {
					this.isCallRetryWaiting = false;
				});
			},
			onCallAttempt(attempt) {
				this.callAttempt = attempt;
				this.hasCallAttemptStarted = true;
				this.callErrorMessage = '';
				this.isCallExpired = false;
			},
			/**
			 * The dead attempt leaves the screen at once: its number, its qr code and its countdown would
			 * otherwise stay usable while the new one is on its way.
			 */
			awaitNewCallAttempt() {
				this.callErrorMessage = '';
				this.isCallExpired = false;
				this.callAttempt = null;
			},
			/**
			 * While the runtime renews the expired window on its own, the screen waits for the new number
			 * instead of showing the expiry for a moment.
			 */
			onCallExpired() {
				if (this.callRuntime?.reachDeadline() === true) {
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
			onCallFailure(status) {
				this.callCaptchaWord = '';
				this.callCaptchaSid = '';
				this.isCallCaptchaVisible = false;
				if (!this.hasCallAttemptStarted && !this.canLoginBySms) {
					this.isCallChannelUnavailable = true;
					this.currentAuthStep = this.isAlternativeMethodsAvailable ? 'alternative' : 'push';
					return;
				}
				if (status === intranet_phoneConfirmation.CallStatus.Expired) {
					this.isCallExpired = true;
					return;
				}
				this.callErrorMessage = this.$Bitrix.Loc.getMessage('INTRANET_AUTH_OTP_CALL_ERROR');
			},
			/**
			 * A confirmed call finishes the login from the call screen, so the captcha it still needs is
			 * shown there even when the user has already moved to the sms channel.
			 */
			onCallCompletionPending() {
				this.isCallCaptchaVisible = true;
				this.currentAuthStep = 'phoneCall';
			},
			/**
			 * The rejected answer has spent the sid, while the call behind it stays confirmed: the fresh
			 * sid brings a new picture to the same call, so the login needs no second outgoing call.
			 */
			onCallCaptchaDemand(captchaSid) {
				this.callCaptchaSid = captchaSid;
				this.callCaptchaWord = '';
				this.callErrorMessage = '';
				this.isCallCaptchaVisible = true;
				this.currentAuthStep = 'phoneCall';
			},
			onCallCaptchaSubmit(captchaWord) {
				this.callCaptchaWord = captchaWord;
				this.isCallCaptchaVisible = false;
				this.callRuntime?.resumeCompletion();
			},
			/**
			 * The completion waits while a required captcha has no answer yet: the server rejects a login
			 * without it, and the client never receives the one time code to submit instead.
			 */
			resolveCallCompletion() {
				if (this.callCaptchaSid !== '' && this.callCaptchaWord === '') {
					return null;
				}
				return {
					rememberDevice: this.rememberOtp && localStorage.getItem('OTP_REMEMBER_CHECKED') === 'Y',
					captchaWord: this.callCaptchaWord,
					captchaSid: this.callCaptchaSid
				};
			},
			/**
			 * The server has already authorized the session, so the page only has to be reopened as the
			 * authorized one.
			 */
			finishLogin() {
				if (this.loginFinisher !== null) {
					this.loginFinisher();
					return;
				}
				if (this.authUrl === '') {
					location.reload();
					return;
				}
				location.assign(this.authUrl);
			},
			onHelpButtonClick() {
				const articleId = this.currentHelpButtonConfig?.articleId;
				const anchor = this.currentHelpButtonConfig?.anchor;
				if (!articleId) {
					return;
				}
				const query = anchor ? `redirect=detail&code=${articleId}&anchor=${encodeURIComponent(anchor)}` : `redirect=detail&code=${articleId}`;
				BX.Helper.show(query);
			},
			initPushOtpSubscription() {
				if (!this.pushOtpConfig) {
					return;
				}
				this.pullClient = new pull_client.PullClient();
				this.pullClient.subscribe({
					moduleId: 'security',
					command: 'pushOtpCode',
					callback: params => {
						this.handlePushOtpCode(params).catch(error => {
							console.error('Push OTP handling failed', error);
						});
					}
				});
				this.startPushOtpPull();
			},
			/**
			 * The call screen keeps a pull connection of its own to another server, so the push factor
			 * gives its connection back while it is not the one the user is answering. The sms step is
			 * the exception: the call attempt stays alive there and can still confirm the login.
			 */
			startPushOtpPull() {
				if (this.pullClient === null) {
					return;
				}
				try {
					this.pullClient.start(this.pushOtpConfig.pullConfig);
				} catch (error) {
					console.error('Push OTP pull start failed', error);
				}
			},
			async handlePushOtpCode(params) {
				const code = params?.code;
				if (!code) {
					return;
				}
				this.currentAuthStep = 'push';
				await this.$nextTick();
				const pushComponent = this.$refs?.authComponent;
				const pushForm = pushComponent?.$refs?.authForm;
				this.applyOtpCode(code, pushComponent, pushForm);
			},
			applyOtpCode(code, componentRef, formRef) {
				if (!formRef || !formRef.USER_OTP) {
					return false;
				}
				const {
					USER_OTP: otpInput,
					OTP_SOURCE: existingOtpSourceInput
				} = formRef;
				otpInput.value = code;
				const otpSourceInput = existingOtpSourceInput ?? main_core.Dom.create('input', {
					attrs: {
						type: 'hidden',
						name: 'OTP_SOURCE'
					}
				});
				if (!existingOtpSourceInput) {
					main_core.Dom.append(otpSourceInput, formRef);
				}
				otpSourceInput.value = 'push';
				const hasCaptcha = Boolean(this.captchaSid);
				if (hasCaptcha && componentRef?.showCaptcha) {
					componentRef.showCaptcha();
					return true;
				}
				formRef.submit();
				return true;
			}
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
	`
	};

	class OtpAuth {
		static #rootNode;
		static #application;
		static init(params) {
			this.#rootNode = params.containerNode;
			if (!main_core.Type.isDomNode(this.#rootNode)) {
				return;
			}
			this.#application = ui_vue3.BitrixVue.createApp(Main, {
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
				userId: params.userId
			});
			const pinia = ui_vue3_pinia.createPinia();
			this.#application.use(pinia);
			this.#application.mount(this.#rootNode);
		}
	}

	exports.Captcha = Captcha;
	exports.OtpAuth = OtpAuth;
	exports.OtpCallAnalyticsEvent = OtpCallAnalyticsEvent;
	exports.sendOtpAnalytics = sendOtpAnalytics;

})(this.BX.Intranet.Login = this.BX.Intranet.Login || {}, BX.Vue3, BX, BX.Vue3.Pinia, BX, BX.Intranet.PhoneConfirmation, BX.UI.Analytics, BX.Intranet.Login.MessengerConfirm, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.UI.IconSet, window, BX.UI.IconSet, BX, BX.UI.System.Alert, BX.UI.System.Alert.Vue);
//# sourceMappingURL=otp.bundle.js.map
