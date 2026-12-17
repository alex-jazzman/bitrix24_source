import { Loc } from 'main.core';
import { MenuItemDesign, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { ActionByRole, ActionByUserType, ChatType, Layout, type ApplicationContext } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { ChatManager } from 'im.v2.lib.chat';
import { showDeleteChatConfirm, showClearChatHistoryConfirm } from 'im.v2.lib.confirm';
import { CopilotManager } from 'im.v2.lib.copilot';
import { Feature, FeatureManager, TariffManager } from 'im.v2.lib.feature';
import { LayoutManager } from 'im.v2.lib.layout';
import { RecentMenu } from 'im.v2.lib.menu';
import { Notifier } from 'im.v2.lib.notifier';
import { PermissionManager } from 'im.v2.lib.permission';
import { Utils } from 'im.v2.lib.utils';
import { ChatService } from 'im.v2.provider.service.chat';
import { Core } from 'im.v2.application.core';
import { type ImModelChat } from 'im.v2.model';

type ClearHistoryActionConfig = {
	action: string,
	phraseCode: string,
	testId: string,
	clearHistory: (dialogId: string) => Promise<void>,
};

const SERVER_PRIVATE_CHAT_TYPE = 'private';
const DEFAULT_CHAT_TYPE = 'default';

// Everything that tells the two items of the clear history submenu apart; the rest they share.
const CLEAR_HISTORY_ACTIONS: ClearHistoryActionConfig[] = [
	{
		action: ActionByRole.deleteHistoryForSelf,
		phraseCode: 'IM_SIDEBAR_MENU_CLEAR_CHAT_FOR_SELF',
		testId: 'im-sidebar-menu-clear-history-for-self',
		clearHistory: (dialogId: string) => (new ChatService()).clearChatHistoryForSelf(dialogId),
	},
	{
		action: ActionByRole.deleteHistoryForAll,
		phraseCode: 'IM_SIDEBAR_MENU_CLEAR_CHAT_FOR_ALL',
		testId: 'im-sidebar-menu-clear-history-for-all',
		clearHistory: (dialogId: string) => (new ChatService()).clearChatHistoryForAll(dialogId),
	},
];

export class MainMenu extends RecentMenu
{
	permissionManager: PermissionManager;

	static events = {
		onAddToChatShow: 'onAddToChatShow',
		onAttachToCollabV2Show: 'onAttachToCollabV2Show',
		onDetachFromCollabV2Show: 'onDetachFromCollabV2Show',
	};

	constructor(applicationContext: ApplicationContext)
	{
		super(applicationContext);

		this.id = 'im-sidebar-context-menu';
		this.permissionManager = PermissionManager.getInstance();
	}

	getMenuOptions(): MenuOptions
	{
		return {
			...super.getMenuOptions(),
			className: this.getMenuClassName(),
			angle: false,
		};
	}

	getMenuItems(): MenuItemOptions[]
	{
		// Q-2: the sidebar of a thread offers the identifier of its chat and nothing else - the rest of
		// the chat menu addresses the parent and has no meaning for a discussion (AC-031).
		if (ThreadManager.isThread(this.context.dialogId))
		{
			return [this.getCopyThreadIdItem()];
		}

		return [
			this.getPinMessageItem(),
			this.getEditItem(),
			this.getCopyItem(),
			this.getAddMembersToChatItem(),
			this.getOpenProfileItem(),
			this.getOpenUserCalendarItem(),
			this.getChatsWithUserItem(),
			this.getCopyInviteLinkItem(),
			this.getCopyDialogIdItem(),
			this.getAttachToCollabV2Item(),
			this.getHideItem(),
			this.getClearHistoryItem(),
			this.getLeaveItem(),
			this.getDeleteItem(),
		];
	}

	getAttachToCollabV2Item(): ?MenuItemOptions
	{
		const isAttachToCollabV2Available = FeatureManager.isFeatureAvailable(Feature.isAttachToCollabV2Available);

		if (!this.#canAttachToCollabV2() || !isAttachToCollabV2Available)
		{
			return null;
		}

		const { parentChatId }: ImModelChat = Core.getStore().getters['chats/get'](this.context.dialogId);
		const isAttached = parentChatId === 0;

		return {
			title: isAttached
				? Loc.getMessage('IM_SIDEBAR_MENU_ATTACH_TO_COLLAB_V2')
				: Loc.getMessage('IM_SIDEBAR_MENU_DETACH_FROM_COLLAB_V2'),
			onClick: () => {
				if (isAttached)
				{
					this.emit(MainMenu.events.onAttachToCollabV2Show);

					return;
				}

				this.emit(MainMenu.events.onDetachFromCollabV2Show);
			},
		};
	}

	getCopyDialogIdItem(): ?MenuItemOptions
	{
		if (this.#isCurrentUserGuest())
		{
			return null;
		}

		if (!FeatureManager.isFeatureAvailable(Feature.chatSharedLinkAvailable))
		{
			return null;
		}

		return this.#buildCopyIdItem(Loc.getMessage('IM_SIDEBAR_MENU_COPY_DIALOG_ID'));
	}

	// The sharing-link feature does not gate this one: it decides how a chat is shared by link, while a
	// thread has no link of its own, and AC-031 asks for the action in the sidebar of every thread.
	getCopyThreadIdItem(): ?MenuItemOptions
	{
		if (this.#isCurrentUserGuest())
		{
			return null;
		}

		return {
			...this.#buildCopyIdItem(Loc.getMessage('IM_SIDEBAR_MENU_COPY_THREAD_ID')),
			dataset: { testid: 'im-sidebar-menu-copy-thread-id' },
		};
	}

	getCopyInviteLinkItem(): ?MenuItemOptions
	{
		if (this.#isCurrentUserGuest())
		{
			return null;
		}

		if (!BX.clipboard.isCopySupported() || this.isUser())
		{
			return null;
		}

		if (this.isCollabChat() && !this.#isCollabV2())
		{
			return null;
		}

		const isGroupCopilotChat = (new CopilotManager()).isGroupCopilotChat(this.context.dialogId);
		const isCopilotChat = (new CopilotManager()).isCopilotChat(this.context.dialogId);
		if (isCopilotChat && !isGroupCopilotChat)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_COPY_INVITE_LINK'),
			onClick: () => {
				const chatLink = ChatManager.buildChatLink(this.context.dialogId);
				if (BX.clipboard.copy(chatLink))
				{
					Notifier.onCopyLinkComplete();
				}

				Analytics.getInstance().chatInviteLink.onCopyContextMenu(this.context.dialogId);
			},
		};
	}

	getEditItem(): ?MenuItemOptions
	{
		const dialog: ImModelChat = Core.getStore().getters['chats/get'](this.context.dialogId, true);
		if (dialog.type === ChatType.vibecodeApp || !this.#canUpdateChat())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_UPDATE_CHAT'),
			onClick: () => {
				Analytics.getInstance().chatEdit.onOpenForm(this.context.dialogId);

				void LayoutManager.getInstance().setLayout({
					name: Layout.updateChat,
					entityId: this.context.dialogId,
				});
			},
		};
	}

	getCopyItem(): ?MenuItemOptions
	{
		if (!this.#canUpdateChat() || !this.#isCollabV2())
		{
			return null;
		}

		const isCollabV2CopyAvailable = TariffManager.collabV2.isCopyAvailable();

		return {
			isLocked: !isCollabV2CopyAvailable,
			title: Loc.getMessage('IM_SIDEBAR_MENU_COPY_CHAT'),
			onClick: () => {
				if (!isCollabV2CopyAvailable)
				{
					TariffManager.collabV2.openCopyFeatureSlider();

					return;
				}

				void LayoutManager.getInstance().setLayout({
					name: Layout.copyCollab,
					entityId: this.context.dialogId,
				});
			},
		};
	}

	getDeleteItem(): ?MenuItemOptions
	{
		const canDelete = this.permissionManager.canPerformActionByRole(ActionByRole.delete, this.context.dialogId);
		if (!canDelete || this.#isCollabV2())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_DELETE_CHAT'),
			dataset: { testid: 'im-sidebar-menu-delete-chat' },
			design: MenuItemDesign.Alert,
			onClick: async () => {
				Analytics.getInstance().chatDelete.onClick(this.context.dialogId);
				if (await this.#isDeletionCancelled())
				{
					return;
				}
				Analytics.getInstance().chatDelete.onConfirm(this.context.dialogId);

				if (this.isCollabChat())
				{
					this.#deleteCollab();

					return;
				}

				this.#deleteChat();
			},
		};
	}

	getOpenUserCalendarItem(): ?MenuItemOptions
	{
		if (!this.isUser())
		{
			return null;
		}

		if (this.isBot() || this.#isCurrentUserGuest() || this.isGuest())
		{
			return null;
		}

		const profileUri = Utils.user.getCalendarLink(this.context.dialogId);

		return {
			title: Loc.getMessage('IM_LIB_MENU_OPEN_CALENDAR_V2'),
			onClick: () => {
				BX.SidePanel.Instance.open(profileUri);
				this.menuInstance.close();
			},
		};
	}

	getAddMembersToChatItem(): ?MenuItemOptions
	{
		if (this.isBot() || this.isChatWithCurrentUser())
		{
			return null;
		}

		const hasCreateChatAccess = this.permissionManager.canPerformActionByUserType(ActionByUserType.createChat);
		if (this.isUser() && !hasCreateChatAccess)
		{
			return null;
		}

		const canPerformActionByRole = this.permissionManager.canPerformActionByRole(
			ActionByRole.extend,
			this.context.dialogId,
		);
		const canPerformActionByUserType = this.permissionManager.canPerformActionByUserType(ActionByUserType.extend);
		if (!canPerformActionByRole || !canPerformActionByUserType)
		{
			return null;
		}

		const title = this.isChannel()
			? Loc.getMessage('IM_SIDEBAR_MENU_INVITE_SUBSCRIBERS')
			: Loc.getMessage('IM_SIDEBAR_MENU_INVITE_MEMBERS_V2');

		return {
			title,
			onClick: () => {
				Analytics.getInstance().userAdd.onChatSidebarClick(this.context.dialogId);
				this.emit(MainMenu.events.onAddToChatShow);
				this.menuInstance.close();
			},
		};
	}

	#buildCopyIdItem(title: string): MenuItemOptions
	{
		return {
			title,
			onClick: async () => {
				await Utils.text.copyToClipboard(this.context.dialogId);

				Notifier.chat.onCopyIdComplete();
			},
		};
	}

	#isCurrentUserGuest(): boolean
	{
		return this.store.getters['users/isGuest'](this.getCurrentUserId());
	}

	getClearHistoryItem(): ?MenuItemOptions
	{
		if (this.isChatWithCurrentUser() || this.isBot())
		{
			return null;
		}

		const nestedItems = CLEAR_HISTORY_ACTIONS.map((actionConfig: ClearHistoryActionConfig) => {
			return this.#getClearHistoryActionItem(actionConfig);
		});

		const canPerformAnyAction = nestedItems.some(Boolean);
		if (!canPerformAnyAction)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_CLEAR_CHAT'),
			dataset: { testid: 'im-sidebar-menu-clear-history' },
			subMenu: {
				items: nestedItems,
			},
		};
	}

	#getClearHistoryActionItem(actionConfig: ClearHistoryActionConfig): ?MenuItemOptions
	{
		const { action, phraseCode, testId, clearHistory } = actionConfig;
		const { dialogId } = this.context;

		const hasPermission = this.#hasServerRuleForAction(action)
			&& this.permissionManager.canPerformActionByRole(action, dialogId);
		if (!hasPermission)
		{
			return null;
		}

		return {
			title: Loc.getMessage(phraseCode),
			dataset: { testid: testId },
			onClick: async () => {
				Analytics.getInstance().chatClearHistory.onClick(dialogId);

				const userChoice = await showClearChatHistoryConfirm(action);
				if (!userChoice)
				{
					return;
				}

				await clearHistory(dialogId);
			},
		};
	}

	/**
	 * A missing rule means the permission map of the server never arrived, and PermissionManager
	 * reads a missing rule as an allowance. History deletion is irreversible, so here it is a denial.
	 */
	#hasServerRuleForAction(action: string): boolean
	{
		const { permissions } = Core.getApplicationData();
		const rulesByChatType = permissions?.byChatType;
		if (!rulesByChatType)
		{
			return false;
		}

		const { type }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);
		const chatType = type === ChatType.user ? SERVER_PRIVATE_CHAT_TYPE : type;
		const rulesForChatType = rulesByChatType[chatType] ?? rulesByChatType[DEFAULT_CHAT_TYPE];

		return Boolean(rulesForChatType?.[action]);
	}

	async #deleteChat(): Promise<void>
	{
		await (new ChatService()).deleteChat(this.context.dialogId);
		void LayoutManager.getInstance().clearCurrentLayoutEntityId();
	}

	async #deleteCollab(): Promise<void>
	{
		Notifier.collab.onBeforeDelete();
		await (new ChatService()).deleteCollab(this.context.dialogId);
		void LayoutManager.getInstance().clearCurrentLayoutEntityId();
		void LayoutManager.getInstance().deleteLastOpenedElementById(this.context.dialogId);
	}

	async #isDeletionCancelled(): Promise<boolean>
	{
		const confirmResult = await showDeleteChatConfirm(this.context.dialogId);
		if (!confirmResult)
		{
			Analytics.getInstance().chatDelete.onCancel(this.context.dialogId);

			return true;
		}

		return false;
	}

	#canUpdateChat(): boolean
	{
		const canByRole = this.permissionManager.canPerformActionByRole(ActionByRole.update, this.context.dialogId);

		// Phase 0 (task 718250): superadmin project chat access
		const dialog: ImModelChat = Core.getStore().getters['chats/get'](this.context.dialogId, true);

		return canByRole || dialog.hasManageCapability;
	}

	#isCollabV2(): boolean
	{
		return this.isCollabChat() && FeatureManager.isFeatureAvailable(Feature.isCollabV2Available);
	}

	#canAttachToCollabV2(): boolean
	{
		return this.permissionManager.canPerformActionByRole(ActionByRole.attachToParent, this.context.dialogId);
	}
}
