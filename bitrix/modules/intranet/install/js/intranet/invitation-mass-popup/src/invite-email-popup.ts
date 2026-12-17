import { Dom, Loc, Tag, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { CloseIconSize, Popup } from 'main.popup';
import { FocusNavigator } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonState } from 'ui.buttons';
import { Headline, Text as TypographyText } from 'ui.system.typography';

import {
	InvitationInput,
	InvitationInputType,
	type InvitationInputOptionType,
	type InvitationInputTypeValue,
} from 'intranet.invitation-input';
import {
	type FiredUser,
	RestoreFiredUsersPopup,
	type RestoreTransport,
} from 'intranet.invitation-restore-popup';

import './style.css';

type InviteType = InvitationInputTypeValue;

type DepartmentControl = {
	getValues: () => number[],
	getGroupValues: () => number[],
};

type Analytics = {
	getDataForAction: (type: string) => Record<string, string>,
};

type InviteResponse = {
	data: {
		invitedUserIds: number[],
		firedUserList?: FiredUser[],
		isRestoreUsersAccessAvailable?: boolean,
	},
};

type InviteEmailPopupOptions = {
	departmentControl: DepartmentControl,
	inviteType: InviteType,
	analytics: Analytics,
	transport: RestoreTransport,
	formatServerErrorMessage?: InvitationInputOptionType['formatServerErrorMessage'],
	initialContacts?: string[],
	onInviteSuccess?: (response: InviteResponse) => void,
};

const SUCCESS_EVENT = 'BX.Intranet.Invitation:showSuccessPopup';

export class InviteEmailPopup
{
	#popup: Popup | null = null;
	#input: InvitationInput | null = null;
	#sendButton: Button | null = null;
	#departmentControl: DepartmentControl;
	#inviteType: InviteType;
	#analytics: Analytics;
	#transport: RestoreTransport;
	#formatServerErrorMessage: InvitationInputOptionType['formatServerErrorMessage'];
	#initialContacts: string[];
	#onInviteSuccess: ((response: InviteResponse) => void) | null;
	#destroyAfterClose: boolean;
	#initiator: HTMLElement | null = null;

	constructor(options: InviteEmailPopupOptions)
	{
		this.#departmentControl = options.departmentControl;
		this.#inviteType = options.inviteType;
		this.#analytics = options.analytics;
		this.#transport = options.transport;
		this.#formatServerErrorMessage = options.formatServerErrorMessage;
		this.#initialContacts = Type.isArray(options.initialContacts) ? options.initialContacts : [];
		this.#onInviteSuccess = Type.isFunction(options.onInviteSuccess) ? options.onInviteSuccess : null;
		this.#destroyAfterClose = Type.isArray(options.initialContacts) || this.#onInviteSuccess !== null;
	}

	show(): void
	{
		this.#initiator = FocusNavigator.getActiveElement();
		const popup = this.#getPopup();
		popup.getFocusTrap()?.setRestoreFocus(() => this.#initiator);
		popup.show();
	}

	#getInput(): InvitationInput
	{
		if (!this.#input)
		{
			this.#input = new InvitationInput({
				id: 'invite-page-popup-invitation-input',
				inputType: this.#inviteType,
				showErrorBeforeSubmit: true,
				formatServerErrorMessage: this.#formatServerErrorMessage,
				onReadySave: this.onReadySaveInputHandler.bind(this),
				onUnreadySave: this.onUnreadySaveInputHandler.bind(this),
				placeholder: this.#getPlaceholder(),
			});
			this.#prefillInput();
		}

		return this.#input;
	}

	#prefillInput(): void
	{
		for (const initialContact of this.#initialContacts)
		{
			if (!Type.isStringFilled(initialContact))
			{
				continue;
			}

			const value = initialContact.trim();
			this.#getInput().addContact(value);
		}
	}

	#getPlaceholder(): string
	{
		switch (this.#inviteType)
		{
			case InvitationInputType.EMAIL:
				return Loc.getMessage('INTRANET_INVITE_DIALOG_INVITE_POPUP_INPUT_EMAIL_PLACEHOLDER') ?? '';
			case InvitationInputType.PHONE:
				return Loc.getMessage('INTRANET_INVITE_DIALOG_REGISTER_INPUT_PHONE_PLACEHOLDER') ?? '';
			default:
				return Loc.getMessage('INTRANET_INVITE_DIALOG_REGISTER_INPUT_EMAIL_OR_PHONE_PLACEHOLDER') ?? '';
		}
	}

	#getPopup(): Popup
	{
		if (!this.#popup)
		{
			this.#popup = new Popup({
				content: this.#getPopupContent(),
				id: 'email-invitation-email',
				className: 'email-invitation-container',
				ariaLabel: Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_TITLE') ?? '',
				focusTrap: {
					initialFocus: () => this.#getInput().getTagSelector().getTextBox(),
					restoreFocus: () => this.#initiator,
				},
				closeIcon: true,
				autoHide: false,
				closeByEsc: true,
				width: 515,
				closeIconSize: CloseIconSize.LARGE,
				padding: 0,
				overlay: { backgroundColor: 'rgba(0, 32, 78, 0.46)' },
				events: {
					onAfterClose: () => {
						if (!this.#destroyAfterClose)
						{
							return;
						}

						this.#popup?.destroy();
						this.#popup = null;
						this.#input = null;
						this.#sendButton = null;
					},
				},
			});
			this.#popup.getPopupContainer().dataset.testid = 'invitation-email-popup';
			const closeButton = this.#popup.getPopupContainer().querySelector('.popup-window-close-icon');
			if (Type.isDomNode(closeButton))
			{
				Dom.attr(closeButton as HTMLElement, {
					'aria-label': Loc.getMessage('BX24_INVITE_DIALOG_BUTTON_CLOSE'),
					'data-testid': 'invitation-email-popup-close-button',
				});
			}
		}

		return this.#popup;
	}

	#getPopupContent(): HTMLElement
	{
		const title = Headline.render(
			Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_TITLE') ?? '',
			{ size: 'sm' },
		);
		const description = TypographyText.render(
			Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_DESCRIPTION_MSGVER_1') ?? '',
			{
				tag: 'p',
				size: 'sm',
				className: 'intranet-invitation-description',
			},
		);

		return Tag.render`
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

	#getActionContent(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-invitation-popup__footer-button-container">
				${this.#getSendButton().render()}
				${this.#getCancelButton().render()}
			</div>
		`;
	}

	#getSendButton(): Button
	{
		this.#sendButton ??= new Button({
			id: 'invite-popup-send-button',
			text: Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_ACTION_SEND') ?? '',
			state: ButtonState.DISABLED,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: { testid: 'invitation-email-popup-send-button' },
			onclick: () => {
				this.#sendInvitations();

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]);

		return this.#sendButton;
	}

	#sendInvitations(): void
	{
		if (this.#sendButton?.getState() === ButtonState.WAITING)
		{
			return;
		}

		const departmentIds = this.#departmentControl.getValues();
		const workgroupIds = this.#departmentControl.getGroupValues();
		this.#sendButton?.setState(ButtonState.WAITING);
		this.#getInput().inviteToDepartmentGroup(
			departmentIds,
			workgroupIds,
			this.#analytics.getDataForAction('mass'),
		)
			.then((response: InviteResponse) => {
				if (response.data.invitedUserIds.length > 0)
				{
					if (this.#onInviteSuccess)
					{
						this.#onInviteSuccess(response);
					}
					else
					{
						EventEmitter.emit(EventEmitter.GLOBAL_TARGET, SUCCESS_EVENT);
					}
				}

				const hasFiredUsers = (response.data.firedUserList?.length ?? 0) > 0;
				if (hasFiredUsers)
				{
					this.#getPopup().getFocusTrap()?.setRestoreFocus(false);
				}

				this.#getPopup().close();
				this.#sendButton?.setState(null);
				if (hasFiredUsers)
				{
					(new RestoreFiredUsersPopup({
						userList: response.data.firedUserList ?? [],
						isRestoreUsersAccessAvailable: response.data.isRestoreUsersAccessAvailable === true,
						transport: this.#transport,
						departmentIds,
						workgroupIds,
						restoreFocusElement: this.#initiator ?? undefined,
					})).show();
				}
			})
			.catch(() => {
				this.#sendButton?.setState(null);
				FocusNavigator.focusTarget(
					this.#getInput().getTagSelector().getTextBox(),
					{ focusVisible: true },
				);
			});
	}

	#getCancelButton(): Button
	{
		return new Button({
			id: 'invite-popup-cancel-button',
			text: Loc.getMessage('INTRANET_INVITE_DIALOG_LOCAL_POPUP_EMAIL_ACTION_CANCEL') ?? '',
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			dataset: { testid: 'invitation-email-popup-cancel-button' },
			onclick: () => {
				this.#getPopup().close();

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]);
	}

	onReadySaveInputHandler(): void
	{
		this.#getSendButton().setState(null);
	}

	onUnreadySaveInputHandler(): void
	{
		this.#getSendButton().setState(ButtonState.DISABLED);
	}
}
