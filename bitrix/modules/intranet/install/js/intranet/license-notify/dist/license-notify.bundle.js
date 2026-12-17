/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_buttons, main_date, ui_designTokens, ui_bannerDispatcher, ui_iconSet_api_core, ui_notificationPanel) {
	'use strict';

	class LicenseNotifier {
		show() {
			throw new Error('Must be implemented in a child class');
		}
		close() {
			throw new Error('Must be implemented in a child class');
		}
	}

	function getPopupMessage(options) {
		if (options.isBlocked === true) {
			return {
				titleCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_TITLE_BLOCKED',
				descriptionCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_BLOCKED_DESCRIPTION_1',
				withDate: false,
				dateSource: null
			};
		}
		if (options.isExpired) {
			return {
				titleCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_TITLE_EXPIRED',
				descriptionCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_EXPIRED_DESCRIPTION_1',
				withDate: true,
				dateSource: 'blockDate'
			};
		}
		return {
			titleCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_TITLE',
			descriptionCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_DESCRIPTION_1',
			withDate: true,
			dateSource: 'expireDate'
		};
	}

	class NotifyPopup extends LicenseNotifier {
		#cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			super();
			this.setOptions(options);
		}
		setOptions(options) {
			this.#cache.set('options', options);
		}
		getOptions() {
			return this.#cache.get('options', null);
		}
		show() {
			ui_bannerDispatcher.BannerDispatcher.critical.toQueue(onDone => {
				const popup = this.#getPopup();
				popup.subscribe('onAfterClose', event => {
					onDone();
				});
				popup.show();
			});
		}
		close() {
			this.#getPopup().close();
		}
		#getPopup() {
			return this.#cache.remember('popup', () => {
				return new main_popup.Popup({
					className: 'bitrix24-notify-popup',
					width: 800,
					padding: 0,
					content: this.#getContent(),
					contentBackground: 'transparent',
					overlay: true,
					closeIcon: true,
					titleBar: false,
					buttons: this.#getButtons(),
					events: {
						onShow: () => {
							main_core.ajax.runComponentAction(LicenseNotify.componentName, 'setLicenseNotifyConfig', {
								mode: 'class',
								data: {
									type: this.getOptions().popupType
								}
							});
						}
					}
				});
			});
		}
		#getContent() {
			return this.#cache.remember('popup-content', () => {
				const message = getPopupMessage(this.getOptions());
				const replacements = message.withDate ? {
					'#DAY_MONTH#': this.#getDate(message.dateSource)
				} : null;
				return main_core.Tag.render`
				<div class="bitrix24-notify-popup-inner">
					<div class="bitrix24-notify-popup-title">
						${main_core.Loc.getMessage(message.titleCode, replacements)}
					</div>
					<div class="bitrix24-notify-popup-block">
						${main_core.Loc.getMessage(message.descriptionCode, replacements)}
					</div>
					${this.getOptions().isPortalWithPartner ? this.#getDescriptionWithPartner() : null}
				</div>
			`;
			});
		}
		#getDate(dateSource) {
			return this.#cache.remember('date', () => {
				const format = main_date.DateTimeFormat.getFormat('DAY_MONTH_FORMAT');
				return main_date.DateTimeFormat.format(format, Number(this.getOptions()[dateSource]));
			});
		}
		#getDescriptionWithPartner() {
			return this.#cache.remember('description-partner', () => {
				return main_core.Tag.render`
				<div class="bitrix24-notify-popup-block">
					${main_core.Loc.getMessage('INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_DESCRIPTION_2')}
				</div>
			`;
			});
		}

		// region Buttons
		#getButtons() {
			if (this.getOptions().isCIS) {
				return [this.#getRenewalButton(), this.getOptions().isAdmin ? this.#getPartnerButton() : null, this.#getMoreInformationButton()];
			}
			return [this.getOptions().isAdmin ? this.#getPartnerButton() : null, this.#getRenewalButton(), this.#getMoreInformationButton()];
		}
		#getPartnerButton() {
			return this.#cache.remember('partner-button', () => {
				if (!this.getOptions().isPortalWithPartner) {
					return null;
				}
				return new ui_buttons.Button({
					color: this.getOptions().isCIS ? ui_buttons.Button.Color.LIGHT_BORDER : ui_buttons.Button.Color.SUCCESS,
					text: main_core.Loc.getMessage('INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_BUTTON_PARTNER'),
					round: true,
					onclick: () => {
						window.open(this.getOptions().urlBuyWithPartner, '_self');
					}
				});
			});
		}
		#getRenewalButton() {
			return this.#cache.remember('renewal-button', () => {
				return new ui_buttons.Button({
					color: this.getOptions().isCIS ? ui_buttons.Button.Color.SUCCESS : ui_buttons.Button.Color.LIGHT_BORDER,
					text: main_core.Loc.getMessage('INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_BUTTON_RENEW_LICENSE'),
					round: true,
					onclick: () => {
						window.open(this.getOptions().urlDefaultBuy, '_blank');
					}
				});
			});
		}
		#getMoreInformationButton() {
			return this.#cache.remember('more-button', () => {
				return new ui_buttons.Button({
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					text: main_core.Loc.getMessage('INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_BUTTON_MORE'),
					round: true,
					onclick: () => {
						window.open(this.getOptions().urlArticle, '_blank');
					}
				});
			});
		}
		// endregion
	}

	class NotifyPanel extends LicenseNotifier {
		#cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			super();
			this.setOptions(options);
		}
		setOptions(options) {
			this.#cache.set('options', options);
		}
		getOptions() {
			return this.#cache.get('options', null);
		}
		#getPanel(onDone) {
			return this.#cache.remember('panel', () => {
				return new ui_notificationPanel.NotificationPanel({
					styleClass: 'ui-notification-panel-red intranet-license-notify-panel',
					content: `<span class="ui-notification-panel-text-padding">${this.#getMessage()}</span>`,
					leftIcon: new ui_iconSet_api_core.Icon({
						icon: ui_iconSet_api_core.Main.WARNING_ALARM,
						color: '#FFFFFF'
					}),
					events: {
						onHide: () => {
							onDone();
						}
					}
				});
			});
		}
		#getMessage() {
			return main_core.Loc.getMessage('INTRANET_NOTIFY_PANEL_FOOTER_LICENSE_NOTIFICATION_TEXT', {
				'#BLOCK_DATE#': this.#getBlockDate(),
				'#LINK_BUY#': this.getOptions().urlBuy,
				'#ARTICLE_LINK#': this.getOptions().urlArticle
			});
		}
		#getBlockDate() {
			const format = main_date.DateTimeFormat.getFormat('DAY_MONTH_FORMAT');
			return main_date.DateTimeFormat.format(format, Number(this.getOptions().blockDate));
		}
		show() {
			ui_bannerDispatcher.BannerDispatcher.critical.toQueue(onDone => {
				this.#getPanel(onDone).show();
			});
		}
		close() {
			this.#cache.get('panel', null)?.hide();
		}
	}

	class LicenseNotify {
		#cache = new main_core.Cache.MemoryCache();
		static componentName = 'bitrix:intranet.notify.panel';
		constructor(options) {
			this.setOptions(options);
		}
		getProvider() {
			return this.#cache.remember(this.getOptions().notify.type, () => {
				if (this.getOptions().notify.type === 'panel') {
					return new NotifyPanel(this.getOptions().notify);
				}
				if (this.getOptions().notify.type === 'popup') {
					return new NotifyPopup(this.getOptions().notify);
				}
				return null;
			});
		}
		setOptions(options) {
			this.#cache.set('options', options);
		}
		getOptions() {
			return this.#cache.get('options', null);
		}
	}

	exports.LicenseNotify = LicenseNotify;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.Main, BX.UI, BX.Main, window, BX.UI, BX.UI.IconSet, BX.UI);
//# sourceMappingURL=license-notify.bundle.js.map
