import { Loc } from 'main.core';
import { InfoHelper } from 'ui.info-helper';
import { Center as NotificationCenter } from 'ui.notification';
import { MenuItemDesign, type MenuItemOptions, type MenuOptions, type MenuSectionOptions } from 'ui.system.menu';

import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import { ActionByRole, ChatType, RestMethod } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { BaseMenu } from 'im.v2.lib.menu';
import { PermissionManager } from 'im.v2.lib.permission';
import { runAction } from 'im.v2.lib.rest';
import { type ImModelChat, type ImModelUser } from 'im.v2.model';

import { CallManager } from 'call.lib.call-manager';

import { SyncCall } from './sync-call';

const MenuSectionCode = Object.freeze({
	main: 'main',
	phone: 'phone',
});

export class CallMenu extends BaseMenu
{
	declare context: ImModelChat;

	constructor()
	{
		super();

		this.id = 'bx-im-chat-header-call-menu';
	}

	getMenuOptions(): MenuOptions
	{
		// MenuOptions type omits the popup offset props that the runtime menu accepts
		return {
			...super.getMenuOptions(),
			className: this.getMenuClassName(),
			angle: true,
			offsetLeft: 4,
			offsetTop: 5,
		} as MenuOptions;
	}

	getMenuClassName(): string
	{
		return 'bx-im-messenger__scope bx-call-chat-header-call-button__scope';
	}

	getMenuItems(): MenuItemOptions[]
	{
		// groupItems is typed MenuItemOptions[] | null[] but filters a mixed nullable list at runtime
		return [
			...this.groupItems(this.#getCallItems() as MenuItemOptions[], MenuSectionCode.main),
			...this.groupItems(
				[this.#getPersonalPhoneItem(), this.#getWorkPhoneItem(), this.#getInnerPhoneItem()] as MenuItemOptions[],
				MenuSectionCode.phone,
			),
		];
	}

	/**
	 * Whether the menu has anything to offer in this chat; the menu itself keeps the context it was opened with.
	 */
	hasMenuItems(context: ImModelChat): boolean
	{
		const openedContext = this.context;
		this.context = context;
		const hasItems = this.getMenuItems().length > 0;
		this.context = openedContext;

		return hasItems;
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		// ui.system.menu types design/title as required, runtime needs only code
		return [{ code: MenuSectionCode.main }, { code: MenuSectionCode.phone }] as MenuSectionOptions[];
	}

	#getCallItems(): Array<Partial<MenuItemOptions> | null>
	{
		// The main button starts the call of Sync itself, so the calls of this module and Sync leave the menu
		if (SyncCall.isPrimary(this.context))
		{
			return [this.#getZoomItem()];
		}

		// Sync 2.0 is the only call the menu offers
		return [
			this.#getSyncCallItem(),
			this.#getZoomItem(),
		];
	}

	#getSyncCallItem(): Partial<MenuItemOptions> | null
	{
		if (!SyncCall.isMenuItemEnabled())
		{
			return null;
		}

		const isAvailable = this.#isCallAvailable(this.context.dialogId);

		return {
			title: Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_SYNC_MSGVER_1') ?? '',
			design: isAvailable ? MenuItemDesign.Default : MenuItemDesign.Disabled,
			onClick: () => {
				if (!isAvailable)
				{
					return;
				}

				SyncCall.start(this.context);
				this.menuInstance.close();
			},
		};
	}

	#getPersonalPhoneItem(): Partial<MenuItemOptions> | null
	{
		const user = this.#getUser();
		if (!user)
		{
			return null;
		}

		const { phones } = user;
		if (!phones.personalMobile)
		{
			return null;
		}

		const title = Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_PERSONAL_PHONE') ?? '';

		return {
			title,
			subtitle: phones.personalMobile,
			onClick: () => {
				void Messenger.startPhoneCall(phones.personalMobile, {});
				this.menuInstance.close();
			},
		};
	}

	#getWorkPhoneItem(): Partial<MenuItemOptions> | null
	{
		const user = this.#getUser();
		if (!user)
		{
			return null;
		}

		const { phones } = user;
		if (!phones.workPhone)
		{
			return null;
		}

		return {
			title: Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_WORK_PHONE') ?? '',
			subtitle: phones.workPhone,
			onClick: () => {
				void Messenger.startPhoneCall(phones.workPhone, {});
				this.menuInstance.close();
			},
		};
	}

	#getInnerPhoneItem(): Partial<MenuItemOptions> | null
	{
		const user = this.#getUser();
		if (!user)
		{
			return null;
		}

		const { phones } = user;
		if (!phones.innerPhone)
		{
			return null;
		}

		return {
			title: Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_INNER_PHONE_MSGVER_1') ?? '',
			subtitle: phones.innerPhone,
			onClick: () => {
				void Messenger.startPhoneCall(phones.innerPhone, {});
				this.menuInstance.close();
			},
		};
	}

	#getZoomItem(): Partial<MenuItemOptions> | null
	{
		const isActive = FeatureManager.isFeatureAvailable(Feature.zoomActive);
		if (!isActive)
		{
			return null;
		}

		const isFeatureAvailable = FeatureManager.isFeatureAvailable(Feature.zoomAvailable);

		return {
			title: Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_ZOOM') ?? '',
			design: isFeatureAvailable ? MenuItemDesign.Default : MenuItemDesign.Disabled,
			onClick: () => {
				if (!isFeatureAvailable)
				{
					InfoHelper.show('limit_video_conference_zoom');

					return;
				}

				this.#requestCreateZoomConference(this.context.dialogId);
				this.menuInstance.close();
			},
		};
	}

	#isCallAvailable(dialogId: string): boolean
	{
		if (CallManager.getInstance().hasActiveCurrentCall(dialogId))
		{
			return true;
		}

		if (CallManager.getInstance().hasActiveAnotherCall(dialogId))
		{
			return false;
		}

		const chatCanBeCalled = CallManager.getInstance().chatCanBeCalled(dialogId);
		const chatIsAllowedToCall = PermissionManager.getInstance().canPerformActionByRole(ActionByRole.call, dialogId);

		return chatCanBeCalled && chatIsAllowedToCall;
	}

	#getUser(): ImModelUser | null
	{
		if (!this.#isUser())
		{
			return null;
		}

		return Core.getStore().getters['users/get'](this.context.dialogId);
	}

	#isUser(): boolean
	{
		return this.context.type === ChatType.user;
	}

	#requestCreateZoomConference(dialogId: string)
	{
		runAction(RestMethod.imV2CallZoomCreate, { data: { dialogId } }).catch((errors) => {
			let errorText = Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_ZOOM_CREATE_ERROR') ?? '';

			const notConnected = errors.some((error: { code: string }) => error.code === 'ZOOM_CONNECTED_ERROR');
			if (notConnected)
			{
				const userProfileUri = `/company/personal/user/${Core.getUserId()}/social_services/`;
				errorText = (Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_ZOOM_CONNECT_ERROR') ?? '')
					.replace('#HREF_START#', `<a href=${userProfileUri}>`)
					.replace('#HREF_END#', '</>');
			}

			NotificationCenter.notify({
				content: errorText,
			});
		});
	}
}
