import { Loc, Type } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { MenuItemDesign, type MenuItemOptions, type MenuSectionOptions, type MenuOptions } from 'ui.system.menu';

import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import {
	ActionByRole,
	EventType,
	SidebarDetailBlock,
	ChatType,
	UserType,
	ActionByUserType,
	UserRole,
	type ApplicationContext,
} from 'im.v2.const';
import { Analytics, AnalyticsSubSection } from 'im.v2.lib.analytics';
import { CallManager } from 'im.v2.lib.call';
import { ChannelManager } from 'im.v2.lib.channel';
import { showLeaveChatConfirm } from 'im.v2.lib.confirm';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { FolderManager } from 'im.v2.lib.folder';
import { InviteManager } from 'im.v2.lib.invite';
import { PermissionManager } from 'im.v2.lib.permission';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelRecentItem, type ImModelUser, type ImModelChat, type ImModelFolder } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';
import { FolderService } from 'im.v2.provider.service.folder';
import { LegacyRecentService } from 'im.v2.provider.service.recent';

import { BaseMenu } from '../base/base';

type MenuItemContext = {
	dialogId: string,
	compactMode?: boolean,
	recentItem?: ImModelRecentItem,
	// Scope of the row the menu was opened on. A list inside a folder names it, the sidebar header
	// menu leaves it out - and then the scope of the pin is resolved by the server.
	folderId?: ?number,
}

const MenuSectionCode = {
	first: 'first',
	second: 'second',
	third: 'third',
};

// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder panel item
// menu follows, so a label never has to be looked up to be known.
const MENU_ID = 'im-recent-context-menu';

const HIDDEN_FOLDERS_SECTION_CODE = 'hidden-folders';
const FOLDER_SUBMENU_MAX_HEIGHT = 380;

export class RecentMenu extends BaseMenu
{
	emitter: EventEmitter;
	context: MenuItemContext;
	callManager: CallManager;
	permissionManager: PermissionManager;
	chatService: ChatService;

	constructor(applicationContext: ApplicationContext)
	{
		super();

		this.id = MENU_ID;
		this.chatService = new ChatService();
		this.callManager = CallManager.getInstance();
		this.permissionManager = PermissionManager.getInstance();

		const { emitter } = applicationContext;
		this.emitter = emitter;
	}

	getMenuOptions(): MenuOptions
	{
		return {
			...super.getMenuOptions(),
			className: this.getMenuClassName(),
		};
	}

	getMenuClassName(): string
	{
		return this.context.compactMode ? '' : super.getMenuClassName();
	}

	getMenuItems(): MenuItemOptions | null[]
	{
		if (this.#isInvitationActive())
		{
			const firstGroupItems = [
				this.getSendMessageItem(),
				this.getOpenProfileItem(),
			];

			return [
				...this.groupItems(firstGroupItems, MenuSectionCode.first),
				...this.groupItems(this.getInviteItems(), MenuSectionCode.second),
			];
		}

		return [
			this.getUnreadMessageItem(),
			this.getPinMessageItem(),
			this.getAddToFolderItem(),
			this.getMuteItem(),
			this.getOpenProfileItem(),
			this.getChatsWithUserItem(),
			this.getHideItem(),
			this.getLeaveItem(),
		];
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		if (this.#isInvitationActive())
		{
			return [
				{ code: MenuSectionCode.first },
				{ code: MenuSectionCode.second },
			];
		}

		return [];
	}

	getSendMessageItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_MENU_WRITE_V2'),
			onClick: () => {
				void Messenger.openChat(this.context.dialogId);
			},
		};
	}

	getOpenItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_MENU_OPEN'),
			onClick: () => {
				void Messenger.openChat(this.context.dialogId);
			},
		};
	}

	getUnreadMessageItem(): ?MenuItemOptions
	{
		const { recentItem, dialogId } = this.context;
		if (!recentItem || this.isGuestRole())
		{
			return null;
		}

		const showReadOption = this.hasCounter();

		return {
			title: showReadOption ? Loc.getMessage('IM_LIB_MENU_READ') : Loc.getMessage('IM_LIB_MENU_UNREAD'),
			onClick: () => {
				if (showReadOption)
				{
					this.chatService.readDialog(dialogId);

					Analytics.getInstance().recentContextMenu.onRead(dialogId);
				}
				else
				{
					this.chatService.unreadDialog(dialogId);
					Analytics.getInstance().recentContextMenu.onUnread(dialogId);
				}
			},
		};
	}

	getPinMessageItem(): ?MenuItemOptions
	{
		const { dialogId, folderId } = this.context;
		if (this.isGuestRole())
		{
			return null;
		}

		const isPinned = this.#isChatPinned();

		return {
			title: isPinned
				? Loc.getMessage('IM_LIB_MENU_UNPIN_MSGVER_1')
				: Loc.getMessage('IM_LIB_MENU_PIN_MSGVER_1'),
			// the marker follows the state the item offers, so a test reads it without the phrase
			dataset: { testid: isPinned ? 'im-recent-context-menu-item-unpin' : 'im-recent-context-menu-item-pin' },
			onClick: () => {
				if (isPinned)
				{
					this.chatService.unpinChat(dialogId, folderId);
					Analytics.getInstance().recentContextMenu.onUnpin(dialogId);
				}
				else
				{
					this.chatService.pinChat(dialogId, folderId);
					Analytics.getInstance().recentContextMenu.onPin(dialogId);
				}

				this.#announcePinResult(!isPinned);
			},
		};
	}

	getAddToFolderItem(): ?MenuItemOptions
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isChatFoldersWebAvailable))
		{
			return null;
		}

		const { chatId, type }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);
		if (!chatId)
		{
			return null;
		}

		if (!FolderManager.canChatBeInFolder(type))
		{
			return null;
		}

		const personalFolders: ImModelFolder[] = this.store.getters['recent/folders/getPersonalList'];

		const items = personalFolders.length === 0
			? [this.#getCreateFolderMenuItem()]
			: this.#getFolderTargetMenuItems(personalFolders, chatId);

		return {
			title: Loc.getMessage('IM_LIB_MENU_ADD_TO_FOLDER'),
			dataset: { testid: `${MENU_ID}-add-to-folder` },
			subMenu: {
				items,
				sections: [{
					code: HIDDEN_FOLDERS_SECTION_CODE,
					title: Loc.getMessage('IM_LIB_MENU_FOLDER_HIDDEN_SECTION'),
				}],
				maxHeight: FOLDER_SUBMENU_MAX_HEIGHT,
			},
		};
	}

	getMuteItem(): ?MenuItemOptions
	{
		const { dialogId } = this.context;
		const canMute = this.permissionManager.canPerformActionByRole(ActionByRole.mute, dialogId);
		if (!canMute)
		{
			return null;
		}

		const { isMuted }: ImModelChat = this.store.getters['chats/get'](dialogId, true);

		return {
			title: isMuted ? Loc.getMessage('IM_LIB_MENU_UNMUTE_2') : Loc.getMessage('IM_LIB_MENU_MUTE_2'),
			onClick: () => {
				if (isMuted)
				{
					this.chatService.unmuteChat(dialogId);
					Analytics.getInstance().recentContextMenu.onUnmute(dialogId);
				}
				else
				{
					this.chatService.muteChat(dialogId);

					Analytics.getInstance().recentContextMenu.onMute(dialogId);
				}
			},
		};
	}

	getOpenProfileItem(): ?MenuItemOptions
	{
		if (!this.isUser() || this.isBot() || this.isCurrentUserGuest() || this.isGuest())
		{
			return null;
		}

		const profileUri = Utils.user.getProfileLink(this.context.dialogId);

		return {
			title: Loc.getMessage('IM_LIB_MENU_OPEN_PROFILE_V2'),
			onClick: () => {
				BX.SidePanel.Instance.open(profileUri);
				Analytics.getInstance().recentContextMenu.onOpenProfile(this.context.dialogId);
			},
		};
	}

	getHideItem(): ?MenuItemOptions
	{
		if (!this.#canHideChat())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_HIDE_MSGVER_1'),
			onClick: () => {
				LegacyRecentService.getInstance().hideChat(this.context.dialogId);
				Analytics.getInstance().recentContextMenu.onHide(this.context.dialogId);
			},
		};
	}

	getLeaveItem(): ?MenuItemOptions
	{
		if (this.isCollabChat())
		{
			return this.#leaveCollab();
		}

		return this.#leaveChat();
	}

	getChatsWithUserItem(): ?MenuItemOptions
	{
		if (!this.isUser() || this.isBot() || this.isChatWithCurrentUser())
		{
			return null;
		}

		const isAnyChatOpened = this.store.getters['application/getLayout'].entityId.length > 0;

		return {
			title: Loc.getMessage('IM_LIB_MENU_FIND_SHARED_CHATS'),
			onClick: async () => {
				if (!isAnyChatOpened)
				{
					await Messenger.openChat(this.context.dialogId);
				}

				this.emitter.emit(EventType.sidebar.open, {
					panel: SidebarDetailBlock.chatsWithUser,
					standalone: true,
					dialogId: this.context.dialogId,
				});
				Analytics.getInstance().recentContextMenu.onFindChatsWithUser(this.context.dialogId);
			},
		};
	}

	// region invitation
	getInviteItems(): MenuItemOptions[]
	{
		const { recentItem } = this.context;
		if (!recentItem)
		{
			return [];
		}

		const items = [];

		let canInvite; // TODO change to APPLICATION variable
		if (Type.isUndefined(BX.MessengerProxy))
		{
			canInvite = true;
			console.error('BX.MessengerProxy.canInvite() method not found in v2 version!');
		}
		else
		{
			canInvite = BX.MessengerProxy.canInvite();
		}

		const canManageInvite = canInvite && Core.getUserId() === recentItem.invitation.originator;
		if (canManageInvite)
		{
			items.push(
				this.getResendInviteItem(),
				this.getCancelInviteItem(),
			);
		}

		return items;
	}

	getResendInviteItem(): ?MenuItemOptions
	{
		const { recentItem, dialogId } = this.context;
		if (!recentItem || !this.#canResendInvitation())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_INVITE_RESEND'),
			onClick: () => {
				InviteManager.resendInvite(dialogId);
			},
		};
	}

	getCancelInviteItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_INVITE_CANCEL'),
			onClick: () => {
				MessageBox.show({
					message: Loc.getMessage('IM_LIB_INVITE_CANCEL_CONFIRM'),
					modal: true,
					buttons: MessageBoxButtons.OK_CANCEL,
					onOk: (messageBox) => {
						InviteManager.cancelInvite(this.context.dialogId);
						messageBox.close();
					},
					onCancel: (messageBox) => {
						messageBox.close();
					},
				});
			},
		};
	}
	// endregion

	getChat(): ImModelChat
	{
		return this.store.getters['chats/get'](this.context.dialogId, true);
	}

	isUser(): boolean
	{
		return this.store.getters['chats/isUser'](this.context.dialogId);
	}

	isBot(): boolean
	{
		if (!this.isUser())
		{
			return false;
		}

		const user: ImModelUser = this.store.getters['users/get'](this.context.dialogId);

		return user.type === UserType.bot;
	}

	isGuest(): boolean
	{
		if (!this.isUser())
		{
			return false;
		}

		return this.store.getters['users/isGuest'](this.context.dialogId);
	}

	isCurrentUserGuest(): boolean
	{
		return this.store.getters['users/isGuest'](this.getCurrentUserId());
	}

	isChannel(): boolean
	{
		return ChannelManager.isChannel(this.context.dialogId);
	}

	isCollabChat(): boolean
	{
		const { type }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);

		return type === ChatType.collab;
	}

	isOpenChat(): boolean
	{
		const { type }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);

		return type === ChatType.open;
	}

	isGuestRole(): boolean
	{
		const { role }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);

		return role === UserRole.guest;
	}

	isChatWithCurrentUser(): boolean
	{
		return this.getCurrentUserId() === Number.parseInt(this.context.dialogId, 10);
	}

	hasCounter(): boolean
	{
		const { dialogId } = this.context;
		const { chatId }: ImModelChat = this.store.getters['chats/get'](dialogId, true);

		const chatCounter = this.store.getters['counters/getCounterByChatId'](chatId);
		const childrenCounter = this.store.getters['counters/getChildrenTotalCounter'](chatId);
		const isChatMarkedUnread = this.store.getters['counters/getUnreadStatus'](chatId);

		return isChatMarkedUnread || chatCounter > 0 || childrenCounter > 0;
	}

	#leaveChat(): ?MenuItemOptions
	{
		const canLeaveChat = this.permissionManager.canPerformActionByRole(ActionByRole.leave, this.context.dialogId);
		if (!canLeaveChat)
		{
			return null;
		}

		const title = this.isChannel()
			? Loc.getMessage('IM_LIB_MENU_LEAVE_CHANNEL')
			: Loc.getMessage('IM_LIB_MENU_LEAVE_MSGVER_1')
		;

		return {
			title,
			onClick: async () => {
				const userChoice = await showLeaveChatConfirm(this.context.dialogId);
				if (userChoice === true)
				{
					this.chatService.leaveChat(this.context.dialogId);
					Analytics.getInstance().recentContextMenu.onLeave(this.context.dialogId);
				}
			},
		};
	}

	#leaveCollab(): ?MenuItemOptions
	{
		const canLeaveChat = this.permissionManager.canPerformActionByRole(ActionByRole.leave, this.context.dialogId);
		const canLeaveCollab = this.permissionManager.canPerformActionByUserType(ActionByUserType.leaveCollab);
		if (!canLeaveChat || !canLeaveCollab)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_LEAVE_MSGVER_1'),
			onClick: async () => {
				const userChoice = await showLeaveChatConfirm(this.context.dialogId);
				if (!userChoice)
				{
					return;
				}

				this.chatService.leaveCollab(this.context.dialogId);
			},
		};
	}

	#canHideChat(): ?boolean
	{
		const { dialogId } = this.context;
		const recentItem = this.#getRecentItem();
		if (!recentItem)
		{
			return null;
		}

		const isInvitation = this.#isInvitationActive();
		const isFakeUser = recentItem.isFakeElement;
		const isAiAssistantBot = this.store.getters['users/bots/isAiAssistant'](dialogId);
		const isGuest = this.store.getters['users/isGuest'](Core.getUserId());

		return !isInvitation && !isFakeUser && !isAiAssistantBot && !isGuest;
	}

	#getRecentItem(): ?ImModelRecentItem
	{
		return this.context.recentItem || this.store.getters['recent/get'](this.context.dialogId);
	}

	/**
	 * The row only moves between the blocks of the list and changes its icon - nothing a screen
	 * reader would report. The gesture is scoped, so the announcement names the folder it acted in;
	 * the header menu leaves the scope to the server and cannot name it, and there the fact of the
	 * pin is all that stays true.
	 */
	#announcePinResult(pinned: boolean): void
	{
		const folderTitle = this.#getContextFolderTitle();
		if (folderTitle === null)
		{
			LiveAnnouncer.announce(Loc.getMessage(
				pinned ? 'IM_LIB_MENU_PIN_ANNOUNCEMENT' : 'IM_LIB_MENU_UNPIN_ANNOUNCEMENT',
			));

			return;
		}

		LiveAnnouncer.announce(Loc.getMessage(
			pinned ? 'IM_LIB_MENU_PIN_FOLDER_ANNOUNCEMENT' : 'IM_LIB_MENU_UNPIN_FOLDER_ANNOUNCEMENT',
			{ '#NAME#': folderTitle },
		));
	}

	// A folder the store cannot name yet is the same case as no folder at all: better an unqualified
	// fact than a place named by an empty pair of quotes.
	#getContextFolderTitle(): ?string
	{
		const { folderId } = this.context;
		if (!Type.isNumber(folderId))
		{
			return null;
		}

		const folder: ?ImModelFolder = this.store.getters['recent/folders/getById'](folderId);

		return Type.isStringFilled(folder?.title) ? folder.title : null;
	}

	// The same rule the reading side follows (see RecentManager.getPinnedIds): the set of a folder is
	// an answer only while the server writes pins per folder. Then the same chat is pinned in one
	// folder and loose in another, and the flag of the row is the state of the lists without a folder.
	// With the feature off the server fans a copy of the pin out to every eligible folder without
	// naming one in the event, so no set of a folder is up to date and the flag of the row is the only
	// fact left.
	#isChatPinned(): boolean
	{
		const { dialogId, folderId } = this.context;
		const useFolderSet = Type.isNumber(folderId)
			&& FeatureManager.isFeatureAvailable(Feature.isFolderScopedPinsAvailable);
		if (useFolderSet)
		{
			return this.store.getters['recent/pinned/getByFolder'](folderId).has(String(dialogId));
		}

		return this.#getRecentItem()?.pinned === true;
	}

	#isInvitationActive(): boolean
	{
		const { recentItem } = this.context;
		if (!recentItem || !recentItem.invitation)
		{
			return false;
		}

		return recentItem.invitation.isActive;
	}

	#canResendInvitation(): boolean
	{
		const { recentItem } = this.context;
		if (!recentItem || !recentItem.invitation)
		{
			return false;
		}

		return recentItem.invitation.canResend;
	}

	// A hidden folder stays a target: the menu only sets it apart under a caption of its own.
	#getFolderTargetMenuItems(folders: ImModelFolder[], chatId: number): MenuItemOptions[]
	{
		const hiddenFolders: ImModelFolder[] = this.store.getters['recent/folders/getHiddenList'];
		const hiddenIds = new Set(hiddenFolders.map((folder: ImModelFolder) => folder.id));

		return folders.map((folder: ImModelFolder) => {
			const item = this.#getFolderTargetMenuItem(folder, chatId);

			return hiddenIds.has(folder.id) ? { ...item, sectionCode: HIDDEN_FOLDERS_SECTION_CODE } : item;
		});
	}

	#getCreateFolderMenuItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_MENU_CREATE_FOLDER'),
			dataset: { testid: `${MENU_ID}-create-folder` },
			onClick: () => {
				Analytics.getInstance().folder.onClickCreateFolder();

				FolderManager.startCreation();
				this.menuInstance.close();
			},
		};
	}

	#getFolderTargetMenuItem(folder: ImModelFolder, chatId: number): MenuItemOptions
	{
		const { definition: { chats } } = folder;

		if (chats.some((chat) => chat.chatId === chatId))
		{
			return this.#getSelectedFolderMenuItem(folder);
		}

		if (chats.length >= FolderManager.getMaxChatsPerFolder())
		{
			return this.#getFullFolderMenuItem(folder);
		}

		return this.#getAvailableFolderMenuItem(folder, chatId);
	}

	#getSelectedFolderMenuItem(folder: ImModelFolder): MenuItemOptions
	{
		return {
			title: folder.title,
			isSelected: true,
			design: MenuItemDesign.Disabled,
			dataset: { testid: `${MENU_ID}-folder-${folder.id}` },
		};
	}

	#getFullFolderMenuItem(folder: ImModelFolder): MenuItemOptions
	{
		return {
			title: folder.title,
			design: MenuItemDesign.Disabled,
			subtitle: Loc.getMessage('IM_LIB_MENU_FOLDER_FULL'),
			dataset: { testid: `${MENU_ID}-folder-${folder.id}` },
		};
	}

	#getAvailableFolderMenuItem(folder: ImModelFolder, chatId: number): MenuItemOptions
	{
		return {
			title: folder.title,
			dataset: { testid: `${MENU_ID}-folder-${folder.id}` },
			onClick: () => {
				Analytics.getInstance().folder.onAddToFolder({
					dialogId: this.context.dialogId,
					subSection: AnalyticsSubSection.recentContextMenu,
				});

				void (new FolderService()).addChats(folder.id, [{ chatId, dialogId: this.context.dialogId }]);
				this.menuInstance.close();
			},
		};
	}
}
