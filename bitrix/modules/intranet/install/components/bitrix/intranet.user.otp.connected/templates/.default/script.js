/* eslint-disable */
(function () {
	'use strict';

	(function () {
		BX.namespace('BX.Intranet.UserOtpConnected');
		BX.Intranet.UserOtpConnected = {
			initLostDeviceWarning(root, params) {
				this.destroyLostDeviceWarning();
				const button = root?.querySelector('[data-role="intranet-otp-device-lost"]');
				if (!button || !root.isConnected) {
					return;
				}
				const content = document.createElement('div');
				content.textContent = params.text;
				const tooltip = new BX.UI.Dialogs.Tooltip({
					bindElement: button,
					content,
					popupOptions: {
						offsetLeft: button.offsetWidth / 2,
						autoHide: true,
						closeByEsc: true,
						events: {
							onPopupClose: () => {
								button.setAttribute('aria-expanded', 'false');
							}
						}
					}
				});
				const click = () => {
					if (tooltip.getPopupWindow().isShown()) {
						tooltip.close();
					} else {
						button.setAttribute('aria-expanded', 'true');
						tooltip.show();
					}
				};
				BX.bind(button, 'click', click);
				const observer = new MutationObserver(() => {
					if (!root.isConnected) {
						this.destroyLostDeviceWarning();
					}
				});
				for (let parent = root.parentNode; parent; parent = parent.parentNode) {
					observer.observe(parent, {
						childList: true
					});
				}
				this.lostDeviceWarning = {
					button,
					tooltip,
					click,
					observer
				};
			},
			destroyLostDeviceWarning() {
				const warning = this.lostDeviceWarning;
				if (!warning) {
					return;
				}
				this.lostDeviceWarning = null;
				warning.observer.disconnect();
				BX.unbind(warning.button, 'click', warning.click);
				warning.button.setAttribute('aria-expanded', 'false');
				warning.tooltip.getPopupWindow().destroy();
			},
			init(params) {
				this.signedParameters = params.signedParameters;
				this.componentName = params.componentName;
				this.otpDays = params.otpDays;
				this.provider = new BX.Intranet.PushOtp.EnablePushOtpProvider({
					intent: params.intent,
					ttl: params.ttl,
					pullConfig: params.pullConfig,
					phoneNumber: params.phoneNumber,
					email: params.email,
					isPhoneNumberConfirmed: params.isPhoneNumberConfirmed,
					canSendSms: params.canSendSms,
					canSendEmail: params.canSendEmail,
					canConfirmByCall: params.canConfirmByCall,
					canSkipDeviceConnect: params.canSkipDeviceConnect,
					signedUserId: params.signedUserId,
					userId: params.userId,
					enablePostConnectFlow: false,
					events: {
						onPopupClose: () => {
							this.reload();
						}
					}
				});
				const popup = this.provider.full();
				const changePhoneNode = document.querySelector("[data-role='intranet-otp-change-phone']");
				if (BX.type.isDomNode(changePhoneNode)) {
					BX.bind(changePhoneNode, 'click', () => {
						if (BX.getClass('BX.Intranet.UserProfile.Security')) {
							BX.Intranet.UserProfile.Security.showOtpComponent();
						}
					});
				}
				const recoveryCodesNode = document.querySelector("[data-role='intranet-recovery-codes']");
				if (BX.type.isDomNode(recoveryCodesNode)) {
					BX.bind(recoveryCodesNode, 'click', () => {
						if (BX.getClass('BX.Intranet.UserProfile.Security')) {
							BX.Intranet.UserProfile.Security.showRecoveryCodesComponent();
						}
					});
				}
				const deferNode = document.querySelector("[data-role='intranet-otp-defer']");
				if (BX.type.isDomNode(deferNode)) {
					BX.bind(deferNode, 'click', () => {
						this.showOtpDaysPopup(deferNode, 'defer');
					});
				}
				const deactivateNode = document.querySelector("[data-role='intranet-otp-deactivate']");
				if (BX.type.isDomNode(deactivateNode)) {
					BX.bind(deactivateNode, 'click', () => {
						this.showOtpDaysPopup(deactivateNode, 'deactivate');
					});
				}
				this.bannerPushOtp = null;
				if (params.canShowBannerPushOtp) {
					if (!params.isOtpActive) {
						this.bannerPushOtp = new BX.Intranet.NotifyBanner.PushOtp({
							clickEnableBtn: () => {
								popup.show();
							}
						});
					} else if (params.isNotPushOtp) {
						this.bannerPushOtp = new BX.Intranet.NotifyBanner.PushOtp({
							clickEnableBtn: () => {
								popup.show();
							},
							clickDisableBtn: event => {
								this.showOtpDaysPopup(event.target);
							}
						});
					}
				}
				if (sessionStorage.getItem('showRecoveryCodesTooltip') && params.tooltipTitle && params.tooltipDescription) {
					sessionStorage.removeItem('showRecoveryCodesTooltip');
					this.showRecoveryTooltip(params.tooltipTitle, params.tooltipDescription);
				}
			},
			reload() {
				this.destroyLostDeviceWarning();
				if (BX.getClass('BX.Intranet.UserProfile.Security')) {
					BX.Intranet.UserProfile.Security.showOtpConnectedComponent();
				} else if (BX.SidePanel && BX.SidePanel.Instance && BX.SidePanel.Instance.getTopSlider()) {
					BX.SidePanel.Instance.reload();
				} else {
					document.location.reload();
				}
			},
			showError(message) {
				if (BX.getClass('BX.Intranet.UserProfile.Security')) {
					BX.Intranet.UserProfile.Security.showErrorPopup(message);
				} else if (BX.UI?.Notification?.Center) {
					BX.UI.Notification.Center.notify({
						content: BX.Text.encode(message)
					});
				} else {
					console.error(message);
				}
			},
			deactivateUserOtp(numDays) {
				BX.ajax.runComponentAction(this.componentName, 'deactivateOtp', {
					signedParameters: this.signedParameters,
					mode: 'ajax',
					data: {
						numDays
					}
				}).then(result => {
					this.reload();
				}, response => {
					this.showError(response.errors?.[0]?.message ?? '');
				});
			},
			activateUserOtp() {
				BX.ajax.runComponentAction(this.componentName, 'activateOtp', {
					signedParameters: this.signedParameters,
					mode: 'ajax',
					data: {}
				}).then(result => {
					this.reload();
				}, response => {
					this.showError(response.errors?.[0]?.message ?? '');
				});
			},
			deferUserOtp(numDays) {
				BX.ajax.runComponentAction(this.componentName, 'deferOtp', {
					signedParameters: this.signedParameters,
					mode: 'ajax',
					data: {
						numDays
					}
				}).then(result => {
					this.reload();
				}, response => {
					this.showError(response.errors?.[0]?.message ?? '');
				});
			},
			getPopupOtpProvider() {
				return this.provider;
			},
			showOtpDaysPopup(bind, handler) {
				handler = handler == 'defer' ? 'defer' : 'deactivate';
				const self = this;
				const daysObj = [];
				for (const i in this.otpDays) {
					daysObj.push({
						text: this.otpDays[i],
						numDays: i,
						onclick(event, item) {
							this.popupWindow.close();
							if (handler === 'deactivate') {
								self.deactivateUserOtp(item.numDays);
							} else {
								self.deferUserOtp(item.numDays);
							}
						}
					});
				}
				BX.PopupMenu.show('securityOtpDaysPopup', bind, daysObj, {
					offsetTop: 10,
					offsetLeft: 0,
					events: {
						onPopupClose() {
							BX.PopupMenu.destroy('securityOtpDaysPopup');
						}
					}
				});
			},
			showRecoveryTooltip(title, description) {
				const bindElement = document.querySelector('#recovery-code-container')?.querySelector('#row-chevron');
				if (!bindElement) {
					return;
				}
				const tooltip = new BX.UI.Dialogs.Tooltip({
					bindElement,
					title,
					content: description,
					minWidth: 250,
					maxWidth: 400,
					popupOptions: {
						id: 'bx-intranet-2fa-recovery-codes-tooltip',
						autoHide: true,
						offsetLeft: 10
					}
				});
				tooltip.show();
			}
		};
	})();

})();
//# sourceMappingURL=script.js.map
