/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_buttons, ui_system_typography, ui_a11y, ui_avatar) {
	'use strict';

	class RestoreFiredUsersPopup {
		#popup;
		#sendButton;
		#userList;
		#departmentIds;
		#workgroupIds;
		#selectedUserIds;
		#transport;
		#popupContainer;
		#isMultipleMode;
		#isRestoreUsersAccessAvailable;
		#restoreFocusElement;
		constructor(options) {
			this.#userList = options.userList;
			this.#isRestoreUsersAccessAvailable = options.isRestoreUsersAccessAvailable;
			this.#transport = options.transport;
			this.#departmentIds = options.departmentIds;
			this.#workgroupIds = options.workgroupIds;
			this.#restoreFocusElement = options.restoreFocusElement ?? null;
			this.#isMultipleMode = this.#userList.length > 1;
			this.#selectedUserIds = this.#userList.map(user => user.id);
		}
		show() {
			if (main_core.Type.isArray(this.#userList) && this.#userList.length > 0) {
				this.#getPopup().show();
			}
		}
		#getPopup() {
			if (!this.#popup) {
				this.#popup = new main_popup.Popup({
					id: 'intranet-restore-fired-users',
					content: this.#isRestoreUsersAccessAvailable ? this.#getPopupContent() : this.#getPopupContentWithoutRestoreAccess(),
					ariaLabel: this.#getAriaLabel(),
					focusTrap: {
						initialFocus: '[data-autofocus]',
						restoreFocus: this.#restoreFocusElement ?? true
					},
					closeByEsc: true,
					closeIcon: true,
					closeIconSize: main_popup.CloseIconSize.LARGE,
					autoHide: true,
					padding: 25,
					width: this.#isRestoreUsersAccessAvailable ? 515 : 400,
					overlay: {
						backgroundColor: 'rgba(0, 32, 78, 0.46)'
					},
					events: {
						onPopupClose: () => {
							this.#popup.destroy();
						}
					}
				});
				this.#popup.getPopupContainer().dataset.testid = 'invitation-restore-fired-users-popup';
			}
			return this.#popup;
		}
		#getAriaLabel() {
			if (this.#isRestoreUsersAccessAvailable) {
				return this.#isMultipleMode ? main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_MULTIPLE') ?? '' : main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_SINGLE', {
					'#LOGIN#': this.#userList[0]?.login
				}) ?? '';
			}
			return this.#isMultipleMode ? main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_MULTIPLE', {
				'#LOGIN#': this.#userList.map(user => user.login).join(', ')
			}) ?? '' : main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_SINGLE', {
				'#LOGIN#': this.#userList[0]?.login
			}) ?? '';
		}
		#getPopupContentWithoutRestoreAccess() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_OK') ?? '',
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					autofocus: '',
					testid: 'invitation-restore-fired-users-popup-ok-button'
				},
				onclick: () => {
					this.#getPopup().close();
					return {};
				}
			}).render();
			return main_core.Tag.render`
			<div data-testid="invitation-restore-fired-users-popup-no-access-content">
				<span class="ui-text --lg">
					${this.#isMultipleMode ? main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_MULTIPLE', {
			'#LOGIN#': `<strong>${this.#userList.map(user => user.login).join(', ')}</strong>`
		}) ?? '' : main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_SINGLE', {
			'#LOGIN#': `<strong>${this.#userList[0]?.login}</strong>`
		}) ?? ''}
				</span>
				<div class="intranet-invitation-popup__footer">
					${button}
				</div>
			</div>
		`;
		}
		#getPopupContent() {
			this.#popupContainer = main_core.Tag.render`
			<div
				data-role="intranet-invitation-fired-popup-container"
				data-testid="invitation-restore-fired-users-popup-content"
			></div>
		`;
			const headTitle = main_core.Tag.render`
			<span class="ui-text --md">
				${this.#isMultipleMode ? main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_MULTIPLE') ?? '' : main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_SINGLE', {
			'#LOGIN#': `<strong>${this.#userList[0]?.login}</strong>`
		}) ?? ''}
			</span>
		`;
			main_core.Dom.append(headTitle, this.#popupContainer);
			const wrapper = main_core.Tag.render`
			<div class="intranet-invitation-fired-popup-wrapper"></div>
		`;
			this.#userList.forEach(user => {
				main_core.Dom.append(this.#getUserBlockContent(user), wrapper);
			});
			main_core.Dom.append(wrapper, this.#popupContainer);
			const buttons = main_core.Tag.render`
			<div class="intranet-invitation-popup__footer">
				${this.#getActionContent()}
			</div>
		`;
			main_core.Dom.append(buttons, this.#popupContainer);
			return this.#popupContainer;
		}
		#getUserRole(user) {
			let roleNode = main_core.Tag.render``;
			if (user.role === 'collaber') {
				roleNode = main_core.Tag.render`
				<span class="ui-text --3xs intranet-invitation-fired-popup-user__name-role --collaber">
					${main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_USER_ROLE_COLLABER') ?? ''}
				</span>
			`;
			}
			if (user.role === 'extranet') {
				roleNode = main_core.Tag.render`
				<span class="ui-text --3xs intranet-invitation-fired-popup-user__name-role --extranet">
					${main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_USER_ROLE_EXTRANET') ?? ''}
				</span>
			`;
			}
			return roleNode;
		}
		#getUserBlockContent(user) {
			let checkboxNode = main_core.Tag.render``;
			const userNameId = `intranet-restore-fired-user-name-${user.id}`;
			if (this.#isMultipleMode) {
				checkboxNode = main_core.Tag.render`
				<div style="margin-left: 10px;">
					<input
						type="checkbox"
						checked
						class="intranet-invitation-checkbox"
						value="${user?.id}"
						aria-labelledby="${userNameId}"
						data-testid="invitation-restore-fired-users-popup-checkbox-${user.id}"
					/>
				</div>
			`;
				if (user.id === this.#userList[0]?.id) {
					checkboxNode.querySelector('input').dataset.autofocus = '';
				}
			}
			const userBlock = main_core.Tag.render`
			<div
				class="intranet-invitation-fired-popup-user__wrapper ${this.#isMultipleMode ? '--filled' : ''}"
				data-testid="invitation-restore-fired-users-popup-user-${user.id}"
			>
				${checkboxNode}
				<div>
					${this.#renderUserAvatar(user)}
				</div>
				<div class="intranet-invitation-fired-popup-user__name-block ${this.#isMultipleMode ? '' : '--wide'}">
					<a
						id="${userNameId}"
						href="${user.profileUrl}"
						class="ui-link ui-link-dashed"
						style="font-size:16px;"
					>${user.name}</a>
					<div>${ui_system_typography.Text.render(user?.position ?? '', {
			size: '2xs',
			className: 'intranet-invitation-fired-popup-user__text'
		})}</div>
					${this.#getUserRole(user)}
				</div>
				<div>
					${user?.email ? main_core.Tag.render`<a href="mailto:${user.email}" class="ui-link ui-link-dashed">${user.email}</a>` : ''}
					<div>${ui_system_typography.Text.render(user?.phoneNumber ?? '', {
			size: '2xs',
			className: 'intranet-invitation-fired-popup-user__text'
		})}</div>
				</div>
			</div>
		`;
			this.#bindCheckboxChange(userBlock);
			return userBlock;
		}
		#bindCheckboxChange(userBlock) {
			const checkbox = userBlock.querySelector('input[type="checkbox"]');
			if (!checkbox) {
				return;
			}
			main_core.Event.bind(checkbox, 'change', () => {
				const userId = Number(checkbox.value);
				if (checkbox.checked) {
					main_core.Dom.addClass(userBlock, '--filled');
					if (!this.#selectedUserIds.includes(userId)) {
						this.#selectedUserIds.push(userId);
					}
				} else {
					main_core.Dom.removeClass(userBlock, '--filled');
					this.#selectedUserIds = this.#selectedUserIds.filter(id => id !== userId);
				}
				this.#checkSendButtonState();
			});
		}
		#renderUserAvatar(user) {
			const avatarWrapper = main_core.Tag.render`<div class='intranet-invitation-fired-popup-user__avatar-wrapper'></div>`;
			const avatarOptions = {
				size: 40,
				userpicPath: user?.photo
			};
			let avatar = null;
			if (user.role === 'collaber') {
				avatar = new ui_avatar.AvatarRoundGuest(avatarOptions);
			} else if (user.role === 'extranet') {
				avatar = new ui_avatar.AvatarRoundExtranet(avatarOptions);
			} else {
				avatar = new ui_avatar.AvatarRound(avatarOptions);
			}
			avatar.renderTo(avatarWrapper);
			return avatarWrapper;
		}
		#getActionContent() {
			return main_core.Tag.render`
			<div class="intranet-invitation-popup__footer-button-container">
				${this.#getSendButton().render()}
				${this.#getPassLoginButton().render()}
			</div>
		`;
		}
		#checkSendButtonState() {
			if (this.#selectedUserIds.length > 0) {
				this.#sendButton.setState(ui_buttons.ButtonState.ACTIVE);
			} else {
				this.#sendButton.setState(ui_buttons.ButtonState.DISABLED);
			}
		}
		#getSendButton() {
			this.#sendButton ??= new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_RESTORE') ?? '',
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					...(this.#isMultipleMode ? {} : {
						autofocus: ''
					}),
					testid: 'invitation-restore-fired-users-popup-restore-button'
				},
				onclick: () => {
					const currentButtonState = this.#sendButton.getState();
					if (currentButtonState === ui_buttons.ButtonState.WAITING || currentButtonState === ui_buttons.ButtonState.DISABLED) {
						return {};
					}
					this.#sendButton.setState(ui_buttons.ButtonState.WAITING);
					this.#transport.send({
						action: 'restoreFiredUsers',
						data: {
							userIds: this.#isMultipleMode ? this.#selectedUserIds : [this.#userList[0].id],
							departmentIds: this.#departmentIds,
							workgroupIds: this.#workgroupIds
						}
					}, reject => {
						this.#transport.onError(reject);
						throw reject;
					}, {
						showSuccessPopup: false
					}).then(response => {
						this.#getPopup().close();
						this.#showSuccessNotification(response.data.restoredUserIds);
					}).catch(reject => {
						this.#sendButton.setState(null);
						console.error(reject);
					});
					return {};
				}
			});
			return this.#sendButton;
		}
		#getPassLoginButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_PASS_LOGIN') ?? '',
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				dataset: {
					testid: 'invitation-restore-fired-users-popup-pass-login-button'
				},
				onclick: () => {
					const helper = top?.BX.Helper;
					if (helper) {
						helper.show('redirect=detail&code=17964466');
					}
					return {};
				}
			});
		}
		#showSuccessNotification(restoredUserIds) {
			const restoredUserIdsNumeric = new Set(restoredUserIds.map(id => Number(id)));
			const restoredUsers = this.#userList.filter(user => restoredUserIdsNumeric.has(user.id));
			const notificationContent = this.#getNotificationContent(restoredUsers);
			const notificationOptions = {
				id: 'restore-notification-success',
				autoHideDelay: 4000,
				closeButton: false,
				autoHide: true,
				content: notificationContent,
				useAirDesign: true
			};
			const notify = BX.UI.Notification.Center.notify(notificationOptions);
			notify.show();
			notify.activateAutoHide();
			ui_a11y.LiveAnnouncer.announce((notificationContent.textContent ?? '').replaceAll(/\s+/g, ' ').trim(), 'polite');
		}
		#getNotificationContent(restoredUsers) {
			return main_core.Tag.render`
			<div
				class="invite-email-notification"
				data-testid="invitation-restore-success-notification"
			>
				<div
					class="invite-email-notification__content"
					data-testid="invitation-restore-success-notification-message"
				>
					<div class="invite-email-notification__description ui-text --2xs">
						${restoredUsers.length > 1 ? main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_SUCCESS_NOTIFICATION_MULTIPLE', {
			'#NAME#': `<strong>${restoredUsers[0]?.name}</strong>`,
			'#NUM#': new Intl.NumberFormat(document.documentElement.lang || undefined).format(restoredUsers.length - 1)
		}) ?? '' : main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_SUCCESS_NOTIFICATION_SINGLE', {
			'#NAME#': `<strong>${restoredUsers[0]?.name}</strong>`
		}) ?? ''}
					</div>
				</div>
			</div>
		`;
		}
	}

	exports.RestoreFiredUsersPopup = RestoreFiredUsersPopup;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.Main, BX.UI, BX.UI.System.Typography, BX.UI.Accessibility, BX.UI);
//# sourceMappingURL=invitation-restore-popup.bundle.js.map
