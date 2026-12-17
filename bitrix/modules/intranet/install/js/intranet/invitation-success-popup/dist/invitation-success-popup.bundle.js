/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y) {
	'use strict';

	class SuccessInvitePopup {
		show(content) {
			const notificationContent = content ?? this.#getNotificationContent();
			notificationContent.dataset.testid = 'invitation-success-notification';
			const notify = BX.UI.Notification.Center.notify({
				id: 'invite-notification-result',
				autoHideDelay: 4000,
				closeButton: false,
				autoHide: true,
				content: notificationContent,
				useAirDesign: true
			});
			notify?.show();
			notify?.activateAutoHide();
			const resultContent = notificationContent.querySelector('.invite-email-notification__content') ?? notificationContent;
			ui_a11y.LiveAnnouncer.announce((resultContent.textContent ?? '').replaceAll(/\s+/g, ' ').trim(), 'polite');
		}
		#getNotificationContent() {
			return main_core.Tag.render`
			<div class="invite-email-notification">
				<div
					class="invite-email-notification__content"
					data-testid="invitation-success-notification-message"
				>
					<div class="invite-email-notification__title ui-text --sm --accent">
						${main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_SUCCESS_TITLE')}
					</div>
					<div class="invite-email-notification__description ui-text --2xs">
						${main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_SUCCESS_DESCRIPTION_MSGVER_1')}
					</div>
				</div>
				<a href="/company/?apply_filter=Y&INVITED=Y" target="_blank" class="ui-link ui-link-secondary ui-link-dashed">
					${main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_SUCCESS_BUTTON')}
				</a>
			</div>
		`;
		}
	}

	exports.SuccessInvitePopup = SuccessInvitePopup;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.UI.Accessibility);
//# sourceMappingURL=invitation-success-popup.bundle.js.map
