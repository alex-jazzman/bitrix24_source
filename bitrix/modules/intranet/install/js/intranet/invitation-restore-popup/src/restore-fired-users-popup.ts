import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { CloseIconSize, Popup } from 'main.popup';
import { AirButtonStyle, Button, ButtonState } from 'ui.buttons';
import { Text } from 'ui.system.typography';
import { LiveAnnouncer } from 'ui.a11y';
import { AvatarRound, AvatarRoundGuest, AvatarRoundExtranet } from 'ui.avatar';
import 'ui.notification';

import './style.css';

export type FiredUser = {
	id: number,
	login: string,
	name: string,
	profileUrl: string,
	role?: string,
	position?: string,
	email?: string,
	phoneNumber?: string,
	photo?: string,
};

export type RestoreTransport = {
	onError: (error: unknown) => void,
	send: (
		request: { action: string, data: { userIds: number[], departmentIds: number[], workgroupIds: number[] } },
		onError: (error: unknown) => void,
		analyticsData: { showSuccessPopup: boolean },
	) => Promise<{ data: { restoredUserIds: number[] } }>,
};

export type RestoreFiredUsersPopupOptionsType = {
	userList: FiredUser[],
	isRestoreUsersAccessAvailable: boolean,
	transport: RestoreTransport,
	departmentIds: number[],
	workgroupIds: number[],
	restoreFocusElement?: HTMLElement,
};

export class RestoreFiredUsersPopup
{
	#popup!: Popup;
	#sendButton!: Button;
	#userList: FiredUser[];
	#departmentIds: number[];
	#workgroupIds: number[];
	#selectedUserIds: number[];
	#transport: RestoreTransport;
	#popupContainer!: HTMLElement;
	#isMultipleMode: boolean;
	#isRestoreUsersAccessAvailable: boolean;
	#restoreFocusElement: HTMLElement | null;

	constructor(options: RestoreFiredUsersPopupOptionsType)
	{
		this.#userList = options.userList;
		this.#isRestoreUsersAccessAvailable = options.isRestoreUsersAccessAvailable;
		this.#transport = options.transport;
		this.#departmentIds = options.departmentIds;
		this.#workgroupIds = options.workgroupIds;
		this.#restoreFocusElement = options.restoreFocusElement ?? null;
		this.#isMultipleMode = this.#userList.length > 1;
		this.#selectedUserIds = this.#userList.map((user) => user.id);
	}

	show(): void
	{
		if (Type.isArray(this.#userList) && this.#userList.length > 0)
		{
			this.#getPopup().show();
		}
	}

	#getPopup(): Popup
	{
		if (!this.#popup)
		{
			this.#popup = new Popup({
				id: 'intranet-restore-fired-users',
				content: this.#isRestoreUsersAccessAvailable
					? this.#getPopupContent()
					: this.#getPopupContentWithoutRestoreAccess(),
				ariaLabel: this.#getAriaLabel(),
				focusTrap: {
					initialFocus: '[data-autofocus]',
					restoreFocus: this.#restoreFocusElement ?? true,
				},
				closeByEsc: true,
				closeIcon: true,
				closeIconSize: CloseIconSize.LARGE,
				autoHide: true,
				padding: 25,
				width: this.#isRestoreUsersAccessAvailable ? 515 : 400,
				overlay: { backgroundColor: 'rgba(0, 32, 78, 0.46)' },
				events: {
					onPopupClose: () => {
						this.#popup.destroy();
					},
				},
			});
			this.#popup.getPopupContainer().dataset.testid = 'invitation-restore-fired-users-popup';
		}

		return this.#popup;
	}

	#getAriaLabel(): string
	{
		if (this.#isRestoreUsersAccessAvailable)
		{
			return this.#isMultipleMode
				? Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_MULTIPLE') ?? ''
				: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_SINGLE', {
					'#LOGIN#': this.#userList[0]?.login,
				}) ?? ''
			;
		}

		return this.#isMultipleMode
			? Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_MULTIPLE', {
				'#LOGIN#': this.#userList.map((user) => user.login).join(', '),
			}) ?? ''
			: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_SINGLE', {
				'#LOGIN#': this.#userList[0]?.login,
			}) ?? ''
		;
	}

	#getPopupContentWithoutRestoreAccess(): HTMLElement
	{
		const button = new Button({
			text: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_OK') ?? '',
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: {
				autofocus: '',
				testid: 'invitation-restore-fired-users-popup-ok-button',
			},
			onclick: () => {
				this.#getPopup().close();

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]).render();

		return Tag.render`
			<div data-testid="invitation-restore-fired-users-popup-no-access-content">
				<span class="ui-text --lg">
					${this.#isMultipleMode
						? Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_MULTIPLE', {
							'#LOGIN#': `<strong>${this.#userList.map((user) => user.login).join(', ')}</strong>`,
						}) ?? ''
						: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_NO_ACCESS_SINGLE', {
							'#LOGIN#': `<strong>${this.#userList[0]?.login}</strong>`,
						}) ?? ''
					}
				</span>
				<div class="intranet-invitation-popup__footer">
					${button}
				</div>
			</div>
		`;
	}

	#getPopupContent(): HTMLElement
	{
		this.#popupContainer = Tag.render`
			<div
				data-role="intranet-invitation-fired-popup-container"
				data-testid="invitation-restore-fired-users-popup-content"
			></div>
		`;

		const headTitle = Tag.render`
			<span class="ui-text --md">
				${this.#isMultipleMode
					? Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_MULTIPLE') ?? ''
					: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_TITLE_SINGLE', {
						'#LOGIN#': `<strong>${this.#userList[0]?.login}</strong>`,
					}) ?? ''
				}
			</span>
		`;
		Dom.append(headTitle, this.#popupContainer);

		const wrapper = Tag.render`
			<div class="intranet-invitation-fired-popup-wrapper"></div>
		`;

		this.#userList.forEach((user) => {
			Dom.append(this.#getUserBlockContent(user), wrapper);
		});

		Dom.append(wrapper, this.#popupContainer);

		const buttons = Tag.render`
			<div class="intranet-invitation-popup__footer">
				${this.#getActionContent()}
			</div>
		`;

		Dom.append(buttons, this.#popupContainer);

		return this.#popupContainer;
	}

	#getUserRole(user: FiredUser): HTMLElement
	{
		let roleNode = Tag.render``;

		if (user.role === 'collaber')
		{
			roleNode = Tag.render`
				<span class="ui-text --3xs intranet-invitation-fired-popup-user__name-role --collaber">
					${Loc.getMessage('INTRANET_INVITE_DIALOG_USER_ROLE_COLLABER') ?? ''}
				</span>
			`;
		}

		if (user.role === 'extranet')
		{
			roleNode = Tag.render`
				<span class="ui-text --3xs intranet-invitation-fired-popup-user__name-role --extranet">
					${Loc.getMessage('INTRANET_INVITE_DIALOG_USER_ROLE_EXTRANET') ?? ''}
				</span>
			`;
		}

		return roleNode;
	}

	#getUserBlockContent(user: FiredUser): HTMLElement
	{
		let checkboxNode = Tag.render``;
		const userNameId = `intranet-restore-fired-user-name-${user.id}`;

		if (this.#isMultipleMode)
		{
			checkboxNode = Tag.render`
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

			if (user.id === this.#userList[0]?.id)
			{
				checkboxNode.querySelector('input')!.dataset.autofocus = '';
			}
		}

		const userBlock = Tag.render`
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
					<div>${Text.render(user?.position ?? '', { size: '2xs', className: 'intranet-invitation-fired-popup-user__text' })}</div>
					${this.#getUserRole(user)}
				</div>
				<div>
					${
						user?.email
							? Tag.render`<a href="mailto:${user.email}" class="ui-link ui-link-dashed">${user.email}</a>`
							: ''
					}
					<div>${Text.render(user?.phoneNumber ?? '', { size: '2xs', className: 'intranet-invitation-fired-popup-user__text' })}</div>
				</div>
			</div>
		`;

		this.#bindCheckboxChange(userBlock);

		return userBlock;
	}

	#bindCheckboxChange(userBlock: HTMLElement): void
	{
		const checkbox = userBlock.querySelector<HTMLInputElement>('input[type="checkbox"]');

		if (!checkbox)
		{
			return;
		}

		Event.bind(checkbox, 'change', () => {
			const userId = Number(checkbox.value);

			if (checkbox.checked)
			{
				Dom.addClass(userBlock, '--filled');
				if (!this.#selectedUserIds.includes(userId))
				{
					this.#selectedUserIds.push(userId);
				}
			}
			else
			{
				Dom.removeClass(userBlock, '--filled');
				this.#selectedUserIds = this.#selectedUserIds.filter((id) => id !== userId);
			}

			this.#checkSendButtonState();
		});
	}

	#renderUserAvatar(user: FiredUser): HTMLElement
	{
		const avatarWrapper = Tag.render`<div class='intranet-invitation-fired-popup-user__avatar-wrapper'></div>`;
		const avatarOptions = {
			size: 40,
			userpicPath: user?.photo,
		};
		let avatar = null;

		if (user.role === 'collaber')
		{
			avatar = new AvatarRoundGuest(avatarOptions);
		}
		else if (user.role === 'extranet')
		{
			avatar = new AvatarRoundExtranet(avatarOptions);
		}
		else
		{
			avatar = new AvatarRound(avatarOptions);
		}

		avatar.renderTo(avatarWrapper);

		return avatarWrapper;
	}

	#getActionContent(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-invitation-popup__footer-button-container">
				${this.#getSendButton().render()}
				${this.#getPassLoginButton().render()}
			</div>
		`;
	}

	#checkSendButtonState(): void
	{
		if (this.#selectedUserIds.length > 0)
		{
			this.#sendButton.setState(ButtonState.ACTIVE);
		}
		else
		{
			this.#sendButton.setState(ButtonState.DISABLED);
		}
	}

	#getSendButton(): Button
	{
		this.#sendButton ??= new Button({
			text: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_RESTORE') ?? '',
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: {
				...(this.#isMultipleMode ? {} : { autofocus: '' }),
				testid: 'invitation-restore-fired-users-popup-restore-button',
			},
			onclick: () => {
				const currentButtonState = this.#sendButton.getState();

				if (currentButtonState === ButtonState.WAITING || currentButtonState === ButtonState.DISABLED)
				{
					return {};
				}

				this.#sendButton.setState(ButtonState.WAITING);

				this.#transport.send(
					{
						action: 'restoreFiredUsers',
						data: {
							userIds: this.#isMultipleMode ? this.#selectedUserIds : [this.#userList[0].id],
							departmentIds: this.#departmentIds,
							workgroupIds: this.#workgroupIds,
						},
					},
					(reject) => {
						this.#transport.onError(reject);
						throw reject;
					},
					{ showSuccessPopup: false },
				).then((response) => {
					this.#getPopup().close();
					this.#showSuccessNotification(response.data.restoredUserIds);
				}).catch((reject) => {
					this.#sendButton.setState(null);
					console.error(reject);
				});

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]);

		return this.#sendButton;
	}

	#getPassLoginButton(): Button
	{
		return new Button({
			text: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_PASS_LOGIN') ?? '',
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			dataset: {
				testid: 'invitation-restore-fired-users-popup-pass-login-button',
			},
			onclick: () => {
				const helper = (top as Window & { BX: typeof BX })?.BX.Helper;
				if (helper)
				{
					helper.show('redirect=detail&code=17964466');
				}

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]);
	}

	#showSuccessNotification(restoredUserIds: number[]): void
	{
		const restoredUserIdsNumeric = new Set(restoredUserIds.map((id) => Number(id)));
		const restoredUsers = this.#userList.filter((user) => restoredUserIdsNumeric.has(user.id));
		const notificationContent = this.#getNotificationContent(restoredUsers);

		const notificationOptions = {
			id: 'restore-notification-success',
			autoHideDelay: 4000,
			closeButton: false,
			autoHide: true,
			content: notificationContent,
			useAirDesign: true,
		};

		const notify = BX.UI.Notification.Center.notify(notificationOptions);
		notify.show();
		notify.activateAutoHide();

		LiveAnnouncer.announce((notificationContent.textContent ?? '').replaceAll(/\s+/g, ' ').trim(), 'polite');
	}

	#getNotificationContent(restoredUsers: FiredUser[]): HTMLElement
	{
		return Tag.render`
			<div
				class="invite-email-notification"
				data-testid="invitation-restore-success-notification"
			>
				<div
					class="invite-email-notification__content"
					data-testid="invitation-restore-success-notification-message"
				>
					<div class="invite-email-notification__description ui-text --2xs">
						${restoredUsers.length > 1
							? Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_SUCCESS_NOTIFICATION_MULTIPLE', {
								'#NAME#': `<strong>${restoredUsers[0]?.name}</strong>`,
								'#NUM#': new Intl.NumberFormat(document.documentElement.lang || undefined)
									.format(restoredUsers.length - 1),
							}) ?? ''
							: Loc.getMessage('INTRANET_INVITE_DIALOG_FIRED_POPUP_SUCCESS_NOTIFICATION_SINGLE', {
								'#NAME#': `<strong>${restoredUsers[0]?.name}</strong>`,
							}) ?? ''
						}
					</div>
				</div>
			</div>
		`;
	}
}
