/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_popup, ui_a11y, ui_buttons, ui_system_typography, intranet_invitationInput, intranet_invitationRestorePopup) {
	'use strict';

	const SUCCESS_EVENT = 'BX.Intranet.Invitation:showSuccessPopup';
	class InviteEmailPopup {
		#popup = null;
		#input = null;
		#sendButton = null;
		#departmentControl;
		#inviteType;
		#analytics;
		#transport;
		#formatServerErrorMessage;
		#initialContacts;
		#onInviteSuccess;
		#destroyAfterClose;
		#initiator = null;
		constructor(options) {
			this.#departmentControl = options.departmentControl;
			this.#inviteType = options.inviteType;
			this.#analytics = options.analytics;
			this.#transport = options.transport;
			this.#formatServerErrorMessage = options.formatServerErrorMessage;
			this.#initialContacts = main_core.Type.isArray(options.initialContacts) ? options.initialContacts : [];
			this.#onInviteSuccess = main_core.Type.isFunction(options.onInviteSuccess) ? options.onInviteSuccess : null;
			this.#destroyAfterClose = main_core.Type.isArray(options.initialContacts) || this.#onInviteSuccess !== null;
		}
		show() {
			this.#initiator = ui_a11y.FocusNavigator.getActiveElement();
			const popup = this.#getPopup();
			popup.getFocusTrap()?.setRestoreFocus(() => this.#initiator);
			popup.show();
		}
		#getInput() {
			if (!this.#input) {
				this.#input = new intranet_invitationInput.InvitationInput({
					id: 'invite-page-popup-invitation-input',
					inputType: this.#inviteType,
					showErrorBeforeSubmit: true,
					formatServerErrorMessage: this.#formatServerErrorMessage,
					onReadySave: this.onReadySaveInputHandler.bind(this),
					onUnreadySave: this.onUnreadySaveInputHandler.bind(this),
					placeholder: this.#getPlaceholder()
				});
				this.#prefillInput();
			}
			return this.#input;
		}
		#prefillInput() {
			for (const initialContact of this.#initialContacts) {
				if (!main_core.Type.isStringFilled(initialContact)) {
					continue;
				}
				const value = initialContact.trim();
				this.#getInput().addContact(value);
			}
		}
		#getPlaceholder() {
			switch (this.#inviteType) {
				case intranet_invitationInput.InvitationInputType.EMAIL:
					return main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_INVITE_POPUP_INPUT_EMAIL_PLACEHOLDER') ?? '';
				case intranet_invitationInput.InvitationInputType.PHONE:
					return main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_REGISTER_INPUT_PHONE_PLACEHOLDER') ?? '';
				default:
					return main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_REGISTER_INPUT_EMAIL_OR_PHONE_PLACEHOLDER') ?? '';
			}
		}
		#getPopup() {
			if (!this.#popup) {
				this.#popup = new main_popup.Popup({
					content: this.#getPopupContent(),
					id: 'email-invitation-email',
					className: 'email-invitation-container',
					ariaLabel: main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_TITLE') ?? '',
					focusTrap: {
						initialFocus: () => this.#getInput().getTagSelector().getTextBox(),
						restoreFocus: () => this.#initiator
					},
					closeIcon: true,
					autoHide: false,
					closeByEsc: true,
					width: 515,
					closeIconSize: main_popup.CloseIconSize.LARGE,
					padding: 0,
					overlay: {
						backgroundColor: 'rgba(0, 32, 78, 0.46)'
					},
					events: {
						onAfterClose: () => {
							if (!this.#destroyAfterClose) {
								return;
							}
							this.#popup?.destroy();
							this.#popup = null;
							this.#input = null;
							this.#sendButton = null;
						}
					}
				});
				this.#popup.getPopupContainer().dataset.testid = 'invitation-email-popup';
				const closeButton = this.#popup.getPopupContainer().querySelector('.popup-window-close-icon');
				if (main_core.Type.isDomNode(closeButton)) {
					main_core.Dom.attr(closeButton, {
						'aria-label': main_core.Loc.getMessage('BX24_INVITE_DIALOG_BUTTON_CLOSE'),
						'data-testid': 'invitation-email-popup-close-button'
					});
				}
			}
			return this.#popup;
		}
		#getPopupContent() {
			const title = ui_system_typography.Headline.render(main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_TITLE') ?? '', {
				size: 'sm'
			});
			const description = ui_system_typography.Text.render(main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_DESCRIPTION_MSGVER_1') ?? '', {
				tag: 'p',
				size: 'sm',
				className: 'intranet-invitation-description'
			});
			return main_core.Tag.render`
			<div class="intranet-invitation-popup" data-testid="invitation-email-popup-content">
				<div class="intranet-invitation-popup__title">
					${title}
				</div>
				<div class="intranet-invitation-popup__body">
					${description}
					<div class="email-popup-container__input" data-testid="invitation-email-popup-input">
						${this.#getInput().render()}
					</div>
				</div>
				<div class="intranet-invitation-popup__footer">
					${this.#getActionContent()}
				</div>
			</div>
		`;
		}
		#getActionContent() {
			return main_core.Tag.render`
			<div class="intranet-invitation-popup__footer-button-container">
				${this.#getSendButton().render()}
				${this.#getCancelButton().render()}
			</div>
		`;
		}
		#getSendButton() {
			this.#sendButton ??= new ui_buttons.Button({
				id: 'invite-popup-send-button',
				text: main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_ACTION_SEND') ?? '',
				state: ui_buttons.ButtonState.DISABLED,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					testid: 'invitation-email-popup-send-button'
				},
				onclick: () => {
					this.#sendInvitations();
					return {};
				}
			});
			return this.#sendButton;
		}
		#sendInvitations() {
			if (this.#sendButton?.getState() === ui_buttons.ButtonState.WAITING) {
				return;
			}
			const departmentIds = this.#departmentControl.getValues();
			const workgroupIds = this.#departmentControl.getGroupValues();
			this.#sendButton?.setState(ui_buttons.ButtonState.WAITING);
			this.#getInput().inviteToDepartmentGroup(departmentIds, workgroupIds, this.#analytics.getDataForAction('mass')).then(response => {
				if (response.data.invitedUserIds.length > 0) {
					if (this.#onInviteSuccess) {
						this.#onInviteSuccess(response);
					} else {
						main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, SUCCESS_EVENT);
					}
				}
				const hasFiredUsers = (response.data.firedUserList?.length ?? 0) > 0;
				if (hasFiredUsers) {
					this.#getPopup().getFocusTrap()?.setRestoreFocus(false);
				}
				this.#getPopup().close();
				this.#sendButton?.setState(null);
				if (hasFiredUsers) {
					new intranet_invitationRestorePopup.RestoreFiredUsersPopup({
						userList: response.data.firedUserList ?? [],
						isRestoreUsersAccessAvailable: response.data.isRestoreUsersAccessAvailable === true,
						transport: this.#transport,
						departmentIds,
						workgroupIds,
						restoreFocusElement: this.#initiator ?? undefined
					}).show();
				}
			}).catch(() => {
				this.#sendButton?.setState(null);
				ui_a11y.FocusNavigator.focusTarget(this.#getInput().getTagSelector().getTextBox(), {
					focusVisible: true
				});
			});
		}
		#getCancelButton() {
			return new ui_buttons.Button({
				id: 'invite-popup-cancel-button',
				text: main_core.Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_ACTION_CANCEL') ?? '',
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				dataset: {
					testid: 'invitation-email-popup-cancel-button'
				},
				onclick: () => {
					this.#getPopup().close();
					return {};
				}
			});
		}
		onReadySaveInputHandler() {
			this.#getSendButton().setState(null);
		}
		onUnreadySaveInputHandler() {
			this.#getSendButton().setState(ui_buttons.ButtonState.DISABLED);
		}
	}

	exports.InviteEmailPopup = InviteEmailPopup;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.Event, BX.Main, BX.UI.Accessibility, BX.UI, BX.UI.System.Typography, BX.Intranet, BX.Intranet);
//# sourceMappingURL=invitation-mass-popup.bundle.js.map
