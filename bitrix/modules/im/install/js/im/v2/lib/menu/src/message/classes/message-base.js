import { Loc, Type } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { type PopupTarget } from 'main.popup';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { MenuItemDesign, type Menu, type MenuItemOptions, type MenuOptions, type MenuSectionOptions } from 'ui.system.menu';

import { Core, type PinLimits } from 'im.v2.application.core';
import {
	EventType,
	PlacementType,
	ActionByRole,
	PromoId,
	UserType,
	MessageComponent,
	SidebarDetailBlock,
	type ApplicationContext,
} from 'im.v2.const';
import { Analytics, MessagePinType } from 'im.v2.lib.analytics';
import { ChannelManager, ThreadManager } from 'im.v2.lib.channel';
import { ChatManager } from 'im.v2.lib.chat';
import {
	showDeleteChannelPostConfirm,
	showDeleteMessageWithThreadConfirm,
	showDownloadAllFilesConfirm,
} from 'im.v2.lib.confirm';
import { CopilotManager } from 'im.v2.lib.copilot';
import { EntityCreator } from 'im.v2.lib.entity-creator';
import { FeatureManager, Feature, VideoNoteDownloadManager } from 'im.v2.lib.feature';
import { MarketManager } from 'im.v2.lib.market';
import { MessageManager } from 'im.v2.lib.message';
import { canHaveThreadEntry, isThreadEntryComponent } from 'im.v2.lib.message-component';
import { Notifier } from 'im.v2.lib.notifier';
import { Parser } from 'im.v2.lib.parser';
import { PermissionManager } from 'im.v2.lib.permission';
import { PromoManager } from 'im.v2.lib.promo';
import { ReactionManager } from 'im.v2.lib.reaction';
import { Utils } from 'im.v2.lib.utils';
import {
	type ImModelMessage,
	type ImModelChat,
	type ImModelFile,
	type ImModelUser,
	type ImModelBot,
} from 'im.v2.model';
import { AiTaskService } from 'im.v2.provider.service.ai-task';
import { DiskService } from 'im.v2.provider.service.disk';
import { canDeleteMessageCompletely, MessageService } from 'im.v2.provider.service.message';

import { BaseMenu } from '../../base/base';
import { MenuFileActions } from '../../file-actions';
import { isEmojiOrSmileOnlyAiTaskSource } from '../ai-task-source';
import { renderPinForMeIcon } from './pin-for-me-icon';

export type MessageMenuContext = ImModelMessage & { dialogId: string };

interface MessageAudienceControllerInstance
{
	getMenuItem(): ?MenuItemOptions;
	onMenuOpened(menu: Menu): void;
	onMenuItemsRefreshed(menu: Menu): void;
	shouldKeepMenuOpen(event: MouseEvent): boolean;
	close(): void;
}

interface MessageMenuReactionPanelInstance
{
	show(target: HTMLElement): void;
	adjustPosition(): void;
	destroy(): void;
}

type MessageMenuAudienceExtension = {
	MessageAudienceController: Function,
	MessageMenuReactionPanel: Function,
};

export const MenuSectionCode = {
	messageAudience: 'messageAudience',
	first: 'first',
	second: 'second',
	third: 'third',
};

export const NestedMenuSectionCode = {
	first: 'first',
	second: 'second',
	third: 'third',
};

// Where the item is declared by the list that builds it. `nested` alone does not mean the item is
// rendered inside a submenu: a short nested list is flattened onto the top level.
export const MenuItemPlacement = {
	topLevel: 'top_level',
	nested: 'nested',
};
// The nested menu is a popup of its own outside the menu container, so a click inside it is told
// from a click in a foreign popup menu by this class and not by the shared container class.
const NESTED_MENU_CLASS = 'bx-im-message-menu__nested-menu';

type BuilderBlock = { type: string, fileIds?: number[], fileId?: number };

const fileIdsFromList = (block: BuilderBlock): number[] => {
	return Type.isArrayFilled(block.fileIds) ? block.fileIds : [];
};

// Builder block files are not duplicated in `message.files`, so the menu joins both sources
// itself. One extractor per block type that carries files; other types contribute nothing.
const FileIdsByBlockType = {
	file: fileIdsFromList,
	gallery: fileIdsFromList,
	audio: (block: BuilderBlock): number[] => (Type.isNumber(block.fileId) ? [block.fileId] : []),
};

const getPinLimits = (): ?PinLimits => Core.getApplicationData().pinLimits;

// A warning before the request only: a server older than the client sends no limits at all, and
// then the check is dropped instead of falling back to a number in the code.
const isPinLimitReached = (count: number, limit: ?number): boolean => {
	return Type.isNumber(limit) && count >= limit;
};

export class MessageMenu extends BaseMenu
{
	emitter: EventEmitter;
	context: MessageMenuContext;
	diskService: DiskService;

	#areNestedItemsInSubMenu: boolean = false;
	#reactionPanel: ?MessageMenuReactionPanelInstance = null;
	#messageAudienceController: ?MessageAudienceControllerInstance = null;
	#reactionPanelClass: ?Function = null;

	constructor(applicationContext: ApplicationContext)
	{
		super();

		this.id = 'bx-im-message-context-menu';
		this.diskService = new DiskService();
		this.marketManager = MarketManager.getInstance();

		const { emitter } = applicationContext;
		this.emitter = emitter;
	}

	getMenuOptions(): MenuOptions
	{
		const options = super.getMenuOptions();

		return {
			...options,
			items: this.#appendMessageAudienceItem(options.items),
			sections: [...options.sections, { code: MenuSectionCode.messageAudience }],
			className: this.getMenuClassName(),
			angle: true,
			offsetLeft: 11,
			minWidth: 238,
			autoHideHandler: this.#shouldHideMenu.bind(this),
		};
	}

	openMenu(context: MessageMenuContext, target: PopupTarget): void
	{
		if (this.menuInstance)
		{
			this.close();
		}
		this.#resetMessageAudience();
		this.#createMessageAudience(context);
		super.openMenu(context, target);

		if (!this.#messageAudienceController)
		{
			return;
		}

		try
		{
			this.#messageAudienceController.onMenuOpened(this.menuInstance);
			this.menuInstance.adjustPositionTree();
			this.#openReactionPanel();
		}
		catch (error)
		{
			this.#handleMessageAudienceError(error);
		}
	}

	close(): void
	{
		this.#resetMessageAudience();
		super.close();
	}

	getMenuItems(): (MenuItemOptions | null)[]
	{
		const firstGroupItems = [
			this.getReplyItem(),
			this.getCreateThreadItem(),
			this.getCopyItem(),
			this.getEditItem(),
			this.getDownloadFileItem(),
			this.getForwardItem(),
			this.getAskCopilotItem(),
			this.getCreateAiTaskItem(),
			this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(),
			...this.getAdditionalItems(),
		];

		const secondGroupItems = [
			this.getDeleteItem(),
			this.getSelectItem(),
		];

		return [
			...this.groupItems(firstGroupItems, MenuSectionCode.first),
			...this.groupItems(secondGroupItems, MenuSectionCode.second),
		];
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: MenuSectionCode.first },
			{ code: MenuSectionCode.second },
		];
	}

	getNestedMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: NestedMenuSectionCode.first },
			{ code: NestedMenuSectionCode.second },
		];
	}

	getSelectItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || !this.isRealMessage())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_SELECT'),
			icon: OutlineIcons.CIRCLE_CHECK,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onSelect(this.context.dialogId);

				this.emitter.emit(EventType.dialog.openBulkActionsMode, {
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});
			},
		};
	}

	getReplyItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_REPLY'),
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onReply(this.context.dialogId);
				this.emitter.emit(EventType.textarea.replyMessage, {
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});
			},
			icon: OutlineIcons.QUOTE,
		};
	}

	getCreateThreadItem(): ?MenuItemOptions
	{
		if (!ThreadManager.canCreateThread(this.context.dialogId))
		{
			return null;
		}

		if (!canHaveThreadEntry(this.context))
		{
			return null;
		}

		// The addition of the menu to the core of AC-001: the item is offered where a thread can be
		// reopened from the plate under the message, and the plate lives on ordinary and file messages
		// alone. The silent entry in the time row keeps no such list on purpose.
		if (!isThreadEntryComponent(this.context))
		{
			return null;
		}

		// AC-004: an existing thread is opened by the plate under the message, not created a second time
		const { chatId: threadChatId, replyCount } = this.store.getters['messages/comments/getByMessageId'](this.context.id);
		if (threadChatId > 0 && replyCount > 0)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_CREATE_THREAD'),
			icon: OutlineIcons.THREAD,
			// through dataset and not through id: id also reconciles the item in updateItems(), and no
			// other item of the menus of im carries one
			dataset: { testid: 'im-message-menu-create-thread' },
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onCreateThread(this.context.dialogId);

				// the same request the plate of an existing thread makes: the thread lives in a panel
				// of the sidebar of its chat
				this.emitter.emit(EventType.sidebar.open, {
					panel: SidebarDetailBlock.threadDetail,
					dialogId: this.context.dialogId,
					entityId: String(this.context.id),
				});
			},
		};
	}

	getForwardItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || !this.isRealMessage())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_FORWARD'),
			icon: OutlineIcons.FORWARD,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onForward(this.context.dialogId);
				this.emitter.emit(EventType.dialog.showForwardPopup, {
					messagesIds: [this.context.id],
				});
			},
		};
	}

	getCopyItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || this.context.text.trim().length === 0)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY'),
			onClick: async () => {
				Analytics.getInstance().messageContextMenu.onCopyText({
					dialogId: this.context.dialogId,
					messageId: this.context.id,
				});

				const textToCopy = Parser.prepareCopy(this.context);

				await Utils.text.copyToClipboard(textToCopy);
				Notifier.message.onCopyComplete();
			},
			icon: OutlineIcons.COPY,
		};
	}

	getCopyLinkItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY_LINK_MSGVER_1'),
			icon: OutlineIcons.LINK,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onCopyLink(this.context.dialogId);

				const textToCopy = ChatManager.buildMessageLink(this.context.dialogId, this.context.id);
				if (BX.clipboard?.copy(textToCopy))
				{
					Notifier.message.onCopyLinkComplete();
				}
			},
		};
	}

	getCopyFileItem(): ?MenuItemOptions
	{
		if (this.context.files.length !== 1)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY_FILE'),
			icon: OutlineIcons.COPY,
			onClick: () => {
				const fileId = this.context.files[0];
				Analytics.getInstance().messageContextMenu.onCopyFile({
					dialogId: this.context.dialogId,
					fileId,
				});

				const textToCopy = Parser.prepareCopyFile(this.context);
				if (BX.clipboard?.copy(textToCopy))
				{
					Notifier.file.onCopyComplete();
				}
			},
		};
	}

	/**
	 * The items of the mark stand first in the "More" submenu, with no level of their own between
	 * them and the reader. An unpinned message offers both kinds, a pinned one only the way back.
	 */
	getPinItems(): MenuItemOptions[]
	{
		if (this.isDeletedMessage())
		{
			return [];
		}

		if (!FeatureManager.isFeatureAvailable(Feature.isPersonalPinAvailable))
		{
			return [this.#getSingleKindPinItem()].filter((item: ?MenuItemOptions) => item !== null);
		}

		return [
			this.getUnpinForAllItem(),
			this.getUnpinForMeItem(),
			this.getPinForAllItem(),
			this.getPinForMeItem(),
		].filter((item: ?MenuItemOptions) => item !== null);
	}

	/**
	 * Message menus of other modules build their own item list and still ask for a single pin item.
	 * They get the shared mark alone, whatever the state of the feature: the personal one comes to
	 * them only with getPinItems().
	 *
	 * @deprecated Use getPinItems().
	 */
	getPinItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage())
		{
			return null;
		}

		return this.#getSingleKindPinItem();
	}

	getPinForAllItem(): ?MenuItemOptions
	{
		if (this.#isPinnedForAll())
		{
			return null;
		}

		// Shown unavailable with a reason rather than taken off the menu: the personal mark next to it
		// is active, so the reader sees that only pinning for everyone is shut off.
		if (!this.#canPinForAll())
		{
			return {
				title: Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ALL'),
				subtitle: Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ALL_LOCKED'),
				icon: OutlineIcons.PIN,
				design: MenuItemDesign.Disabled,
				isLocked: true,
				dataset: { testid: 'im-message-menu-pin-for-all-locked' },
			};
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ALL'),
			icon: OutlineIcons.PIN,
			dataset: { testid: 'im-message-menu-pin-for-all' },
			onClick: () => this.#pinForAll(),
		};
	}

	getUnpinForAllItem(): ?MenuItemOptions
	{
		if (!this.#canPinForAll() || !this.#isPinnedForAll())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_UNPIN_FOR_ALL'),
			icon: OutlineIcons.UNPIN,
			dataset: { testid: 'im-message-menu-unpin-for-all' },
			onClick: () => this.#unpinForAll(),
		};
	}

	// The personal mark asks for no right at all: it is available wherever the message itself is.
	getPinForMeItem(): ?MenuItemOptions
	{
		if (this.#isPinnedForMe())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ME'),
			// the glyph of "pin and me": the icon set carries no such one yet
			svg: renderPinForMeIcon(),
			dataset: { testid: 'im-message-menu-pin-personal' },
			onClick: () => this.#pinForMe(),
		};
	}

	getUnpinForMeItem(): ?MenuItemOptions
	{
		if (!this.#isPinnedForMe())
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_UNPIN_FOR_ME'),
			icon: OutlineIcons.UNPIN,
			dataset: { testid: 'im-message-menu-unpin-personal' },
			onClick: () => this.#unpinForMe(),
		};
	}

	getFavoriteItem(): MenuItemOptions
	{
		if (this.isDeletedMessage())
		{
			return null;
		}

		const isInFavorite = this.store.getters['sidebar/favorites/isFavoriteMessage'](this.context.chatId, this.context.id);

		const menuItemText = isInFavorite
			? Loc.getMessage('IM_DIALOG_CHAT_MENU_REMOVE_FROM_SAVED')
			: Loc.getMessage('IM_DIALOG_CHAT_MENU_SAVE')
		;

		return {
			title: menuItemText,
			icon: OutlineIcons.FAVORITE,
			onClick: () => {
				const messageService = new MessageService({ chatId: this.context.chatId });
				if (isInFavorite)
				{
					messageService.removeMessageFromFavorite(this.context.id);
				}
				else
				{
					Analytics.getInstance().messageContextMenu.onAddFavorite({
						dialogId: this.context.dialogId,
						messageId: this.context.id,
					});

					messageService.addMessageToFavorite(this.context.id);
				}
			},
		};
	}

	getMarkItem(): ?MenuItemOptions
	{
		const canUnread = this.context.viewed && !this.isOwnMessage();

		const dialog = this.#getChat();
		const isMarked = this.context.id === dialog.markedId;
		if (!canUnread || isMarked)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_MARK'),
			icon: OutlineIcons.NEW_MESSAGE,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onMark(this.context.dialogId);

				const messageService = new MessageService({ chatId: this.context.chatId });
				messageService.markMessage(this.context.id);
			},
		};
	}

	getCreateTaskItem(placement: string = MenuItemPlacement.topLevel): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || this.#isStickerMessage())
		{
			return null;
		}

		if (!EntityCreator.canCreateTaskForChat(this.context.dialogId))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_CREATE_TASK_MSGVER_1'),
			icon: OutlineIcons.TASK,
			dataset: { testid: 'im-message-menu-create-task' },
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onCreateTask(this.context.dialogId, {
					isInNestedMenu: this.#isItemInNestedMenu(placement),
				});

				const entityCreator = new EntityCreator(this.context.chatId);
				void entityCreator.createTaskForMessage(this.context.id);
			},
		};
	}

	isAiTaskFromMessageAvailable(): boolean
	{
		return FeatureManager.isFeatureAvailable(Feature.isAiTaskFromMessageAvailable);
	}

	getCreateAiTaskItem(): ?MenuItemOptions
	{
		if (!this.isAiTaskFromMessageAvailable())
		{
			return null;
		}

		if (
			this.isDeletedMessage()
			|| this.#isStickerMessage()
			|| this.#isSystemMessage()
			|| this.#isCurrentUserGuest()
			|| isEmojiOrSmileOnlyAiTaskSource(this.context, this.#getAiTaskQuoteData())
		)
		{
			return null;
		}

		const isBGPTv2 = FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available);

		return {
			title: Loc.getMessage('IM_LIB_MENU_CREATE_AI_TASK'),
			icon: OutlineIcons.AI_STARS,
			design: isBGPTv2 ? MenuItemDesign.BitrixGPT : MenuItemDesign.Copilot,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onCreateAiTask(this.context.dialogId);

				const messageId = this.context.id;
				const chatId = this.context.chatId;
				void (new AiTaskService()).createForMessage(messageId, { chatId });
			},
		};
	}

	getCreateMeetingItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || !this.isRealMessage() || this.#isStickerMessage())
		{
			return null;
		}

		if (!EntityCreator.canCreateMeetingForChat(this.context.dialogId))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_CREATE_MEETING_MSGVER_1'),
			icon: OutlineIcons.CALENDAR_WITH_SLOTS,
			dataset: { testid: 'im-message-menu-create-meeting' },
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onCreateEvent(this.context.dialogId);

				const entityCreator = new EntityCreator(this.context.chatId);
				void entityCreator.createMeetingForMessage(this.context.id);
			},
		};
	}

	getEditItem(): ?MenuItemOptions
	{
		if (!MessageManager.isEditable(this.context.id))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_EDIT'),
			icon: OutlineIcons.EDIT_L,
			dataset: { testid: 'im-message-menu-edit' },
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onEdit(this.context.dialogId);

				this.emitter.emit(EventType.textarea.editMessage, {
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});
			},
		};
	}

	getAskCopilotItem(): ?MenuItemOptions
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isCopilotMentionAvailable))
		{
			return null;
		}

		if (!this.canSendMessage() || this.isDeletedMessage())
		{
			return null;
		}

		const isChannel = ChannelManager.isChannel(this.context.dialogId);
		if (isChannel)
		{
			return null;
		}

		const copilotBotDialogId = this.store.getters['users/bots/getCopilotBotDialogId'];
		const { name: mentionText } = this.store.getters['users/get'](copilotBotDialogId, true);
		const title = Loc.getMessage('IM_DIALOG_CHAT_MENU_ASK_COPILOT_MSGVER_1', {
			'#COPILOT_NAME#': (new CopilotManager()).getName(),
		});

		const isBGPTv2 = FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available);
		const icon = isBGPTv2 ? OutlineIcons.BITRIX_GPT : OutlineIcons.COPILOT;
		const design = isBGPTv2 ? MenuItemDesign.BitrixGPT : MenuItemDesign.Copilot;

		return {
			title,
			icon,
			design,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onAskCopilot(this.context.dialogId);
				this.emitter.emit(EventType.textarea.insertMention, {
					mentionText,
					mentionReplacement: Utils.text.getMentionBbCode(copilotBotDialogId, mentionText),
					dialogId: this.context.dialogId,
				});

				this.emitter.emit(EventType.textarea.replyMessage, {
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});
			},
		};
	}

	getDeleteItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage())
		{
			if (this.#isSystemMessage())
			{
				return null;
			}

			if (!canDeleteMessageCompletely(this.context.id, this.context.chatId))
			{
				return null;
			}
		}

		if (!this.isDeletedMessage() && (!this.#canDeleteOwn() || !this.#canDeleteOthers()))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_DELETE'),
			design: MenuItemDesign.Alert,
			icon: OutlineIcons.TRASHCAN,
			onClick: this.#onDelete.bind(this),
		};
	}

	#canDeleteOwn(): boolean
	{
		return !this.isOwnMessage() || PermissionManager.getInstance().canPerformActionByRole(
			ActionByRole.deleteOwnMessage,
			this.context.dialogId,
		);
	}

	#canDeleteOthers(): boolean
	{
		return this.isOwnMessage() || PermissionManager.getInstance().canPerformActionByRole(
			ActionByRole.deleteOthersMessage,
			this.context.dialogId,
		);
	}

	#getChat(): ImModelChat
	{
		return this.store.getters['chats/getByChatId'](this.context.chatId);
	}

	getMarketItems(): MenuItemOptions[]
	{
		const { dialogId, id } = this.context;
		const placements = this.marketManager.getAvailablePlacementsByType(PlacementType.contextMenu, dialogId);
		const marketMenuItem = [];

		const context = { messageId: id, dialogId };

		placements.forEach((placement) => {
			marketMenuItem.push({
				title: placement.title,
				icon: OutlineIcons.MARKET,
				onClick: () => {
					void MarketManager.openSlider(placement, context);
				},
			});
		});

		const MARKET_ITEMS_LIMIT = 10;

		return marketMenuItem.slice(0, MARKET_ITEMS_LIMIT);
	}

	getDownloadFileItem(): ?MenuItemOptions
	{
		const files = this.#getAvailableFiles();
		if (!Type.isArrayFilled(files))
		{
			return null;
		}

		if (files.length === 1)
		{
			return this.#getDownloadSingleFileItem(files[0]);
		}

		return this.#getDownloadSeveralFilesItem(files);
	}

	getSaveToDiskItem(): ?MenuItemOptions
	{
		const files = this.#getAvailableFiles();
		if (!Type.isArrayFilled(files))
		{
			return null;
		}

		const isSingleFile = files.length === 1;
		const menuItemText = isSingleFile
			? Loc.getMessage('IM_DIALOG_CHAT_MENU_SAVE_ON_DISK_MSGVER_1')
			: Loc.getMessage('IM_DIALOG_CHAT_MENU_SAVE_ALL_ON_DISK');

		return {
			title: menuItemText,
			icon: OutlineIcons.FOLDER_24,
			dataset: { testid: 'im-message-menu-save-on-disk' },
			onClick: async function() {
				Analytics.getInstance().messageContextMenu.onSaveOnDisk({
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});

				try
				{
					await this.diskService.save(files.map((file) => file.id));
					Notifier.file.onDiskSaveComplete(isSingleFile);
				}
				catch (error)
				{
					MenuFileActions.notifyError(error);
				}
			}.bind(this),
		};
	}

	getAdditionalItems(): MenuItemOptions[]
	{
		const items = this.getNestedItems();
		this.#areNestedItemsInSubMenu = this.#needNestedMenu(items);

		if (this.#areNestedItemsInSubMenu)
		{
			return [{
				title: Loc.getMessage('IM_DIALOG_CHAT_MENU_MORE'),
				subMenu: {
					items,
					sections: this.getNestedMenuGroups(),
					className: NESTED_MENU_CLASS,
				},
			}];
		}

		return items;
	}

	getNestedItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			...this.getPinItems(),
			this.getCopyLinkItem(),
			this.getCopyFileItem(),
			this.getMarkItem(),
			this.getFavoriteItem(),
			this.getSaveToDiskItem(),
			this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null,
			this.getCreateMeetingItem(),
		];

		return [
			...this.groupItems(firstGroupItems, NestedMenuSectionCode.first),
			...this.groupItems(this.getMarketItems(), NestedMenuSectionCode.second),
		];
	}

	isOwnMessage(): boolean
	{
		return this.context.authorId === Core.getUserId();
	}

	isDeletedMessage(): boolean
	{
		return this.context.isDeleted;
	}

	isRealMessage(): boolean
	{
		return this.store.getters['messages/isRealMessage'](this.context.id);
	}

	canSendMessage(): boolean
	{
		const dialog = Core.getStore().getters['chats/get'](this.context.dialogId, true);

		if (!dialog.isTextareaEnabled)
		{
			return false;
		}

		return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.send, this.context.dialogId);
	}

	#appendMessageAudienceItem(items: MenuItemOptions[]): MenuItemOptions[]
	{
		try
		{
			const messageAudienceItem = this.#messageAudienceController?.getMenuItem();
			if (messageAudienceItem)
			{
				return [...items, { ...messageAudienceItem, sectionCode: MenuSectionCode.messageAudience }];
			}
		}
		catch (error)
		{
			this.#handleMessageAudienceError(error);
		}

		return items;
	}

	#createMessageAudience(context: MessageMenuContext): void
	{
		try
		{
			const extension: ?MessageMenuAudienceExtension = window.BX?.Messenger?.v2?.Lib;
			if (!extension?.MessageAudienceController || !extension?.MessageMenuReactionPanel)
			{
				return;
			}

			this.#reactionPanelClass = extension.MessageMenuReactionPanel;
			let controller: ?MessageAudienceControllerInstance = null;
			controller = new extension.MessageAudienceController({
				context,
				emitter: this.emitter,
				store: this.store,
				onItemsChange: () => {
					if (controller && this.#messageAudienceController === controller)
					{
						this.#refreshMenuItems();
					}
				},
			});
			this.#messageAudienceController = controller;
		}
		catch (error)
		{
			this.#handleMessageAudienceError(error);
		}
	}

	#resetMessageAudience(): void
	{
		const controller = this.#messageAudienceController;
		const panel = this.#reactionPanel;
		this.#messageAudienceController = null;
		this.#reactionPanel = null;
		this.#reactionPanelClass = null;

		try
		{
			controller?.close();
		}
		catch (error)
		{
			console.error('MessageMenu: failed to close message audience', error);
		}

		try
		{
			panel?.destroy();
		}
		catch (error)
		{
			console.error('MessageMenu: failed to close reaction panel', error);
		}
	}

	#handleMessageAudienceError(error: Error): void
	{
		console.error('MessageMenu: message audience failed', error);
		this.#resetMessageAudience();
		if (this.menuInstance)
		{
			this.menuInstance.updateItems(this.getMenuItems().filter((item) => item !== null));
			this.menuInstance.adjustPositionTree();
		}
	}

	#refreshMenuItems(): void
	{
		if (!this.menuInstance)
		{
			return;
		}

		try
		{
			this.menuInstance.updateItems(
				this.#appendMessageAudienceItem(this.getMenuItems().filter((item) => item !== null)),
			);
			this.#messageAudienceController?.onMenuItemsRefreshed(this.menuInstance);
			this.menuInstance?.adjustPositionTree();
			this.#reactionPanel?.adjustPosition();
		}
		catch (error)
		{
			this.#handleMessageAudienceError(error);
		}
	}

	#shouldHideMenu(event: MouseEvent): boolean
	{
		const target = event.target;
		if (!(target instanceof Element))
		{
			return true;
		}

		if (this.menuInstance?.getPopupContainer().contains(target))
		{
			return false;
		}

		// Clicks in our own nested menu and in the reaction picker must not close the menu. The
		// picker is shown in document.body, and its expand button only unfolds the full set in
		// place - closing the menu here would destroy the panel the user has just opened.
		if (target.closest(`.${NESTED_MENU_CLASS}, .reactions-select-popover`))
		{
			return false;
		}

		return !this.#messageAudienceController?.shouldKeepMenuOpen(event);
	}

	#openReactionPanel(): void
	{
		if (!this.#reactionPanelClass || !this.#canShowReactionPanel())
		{
			return;
		}

		this.#reactionPanel = new this.#reactionPanelClass({
			onSelect: (reaction: string) => this.#handleReactionSelect(reaction),
		});
		this.#reactionPanel.show(this.menuInstance.getPopupContainer());
	}

	#canShowReactionPanel(): boolean
	{
		if (this.isDeletedMessage() || !this.isRealMessage() || this.context.error)
		{
			return false;
		}

		const canSetReactionsByRole = PermissionManager.getInstance().canPerformActionByRole(
			ActionByRole.setReaction,
			this.context.dialogId,
		);
		if (!canSetReactionsByRole)
		{
			return false;
		}

		const user: ?ImModelUser = this.store.getters['users/get'](this.context.dialogId);
		if (user?.type === UserType.bot)
		{
			const bot: ?ImModelBot = this.store.getters['users/bots/getByUserId'](this.context.authorId);

			return Boolean(bot?.reactionsEnabled);
		}

		return true;
	}

	#handleReactionSelect(reaction: string): void
	{
		Analytics.getInstance().messageContextMenu.onReactionSelect(this.context.dialogId);

		ReactionManager.toggleReaction(this.context.id, reaction);

		this.close();
	}

	#isStickerMessage(): boolean
	{
		// A network sticker has no local pack, so it never gets a record in the sticker store.
		return this.store.getters['stickers/messages/isSticker'](this.context.id)
			|| this.context.componentId === MessageComponent.NetworkStickerMessage
		;
	}

	#isSystemMessage(): boolean
	{
		return this.context.authorId === 0;
	}

	#getAiTaskQuoteData(): ?ImModelMessage[]
	{
		const hasBuilderBlocks = this.store.getters['messages/builder/hasBlocks'];
		if (hasBuilderBlocks?.(this.context.id))
		{
			return null;
		}

		const quotes = [];
		const visitedIds = new Set([this.context.id]);
		let replyId = this.context.replyId;
		while (replyId)
		{
			if (visitedIds.has(replyId))
			{
				return null;
			}

			const quote = this.store.getters['messages/getById']?.(replyId);
			if (!quote || hasBuilderBlocks?.(replyId))
			{
				return null;
			}

			visitedIds.add(replyId);
			quotes.push(quote);
			replyId = quote.replyId;
		}

		return quotes;
	}

	#isItemInNestedMenu(placement: string): boolean
	{
		return placement === MenuItemPlacement.nested && this.#areNestedItemsInSubMenu;
	}

	#needNestedMenu(additionalItems: MenuItemOptions[]): boolean
	{
		const NESTED_MENU_MIN_ITEMS = 3;
		const menuItems = additionalItems.filter((item) => item !== null);

		return menuItems.length >= NESTED_MENU_MIN_ITEMS;
	}

	// Block files join the menu only under the option that renders the blocks themselves. With the
	// option off the menu stays what it was before the blocks feature: plain attachments only.
	#getBlockFileIds(): number[]
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isMessageFileAudioBlockAvailable))
		{
			return [];
		}

		const blocks: BuilderBlock[] = this.store.getters['messages/builder/getBlocks'](this.context.id) ?? [];

		return blocks.flatMap((block) => FileIdsByBlockType[block.type]?.(block) ?? []);
	}

	// Every file of the message: plain attachments plus the files of its builder blocks.
	#allFileIds(): number[]
	{
		const messageFileIds = Type.isArray(this.context.files) ? this.context.files : [];

		return [...new Set([...messageFileIds, ...this.#getBlockFileIds()])];
	}

	// A block can point at a file the store has no model for (deleted, no access). Such a file is not
	// rendered in the message either, so the file items are built from the resolved models only.
	// A video note obeys the portal download policy on top of that, and an allowed one still needs a
	// link: a live update can bring the model back with an empty `urlDownload`.
	#getAvailableFiles(): ImModelFile[]
	{
		return this.#allFileIds()
			.map((fileId) => this.store.getters['files/get'](fileId))
			.filter((file) => file !== null)
			.filter((file) => !VideoNoteDownloadManager.isForbiddenFor(file))
			.filter((file) => !file.isVideoNote || VideoNoteDownloadManager.hasUsableDownloadUrl(file));
	}

	async #onDelete()
	{
		const { id: messageId, dialogId, chatId } = this.context;
		Analytics.getInstance().messageContextMenu.onDelete({ messageId, dialogId });

		if (await this.#isDeletionCancelled())
		{
			return;
		}

		const messageService = new MessageService({ chatId });
		messageService.deleteMessages([messageId]);
	}

	async #isDeletionCancelled(): Promise<boolean>
	{
		if (await this.#isDeletionConfirmed())
		{
			return false;
		}

		const { id: messageId, dialogId } = this.context;
		Analytics.getInstance().messageContextMenu.onCancelDelete({ messageId, dialogId });

		return true;
	}

	// Confirmed without a question everywhere the deletion takes nothing but the message itself.
	// A channel post keeps the confirm it has always had; a message of a thread-capable chat gets one
	// of its own as soon as the thread under it holds replies.
	async #isDeletionConfirmed(): Promise<boolean>
	{
		if (ChannelManager.isChannel(this.context.dialogId))
		{
			return showDeleteChannelPostConfirm();
		}

		const replyCount = this.#getThreadReplyCount();
		if (replyCount === 0)
		{
			return true;
		}

		return showDeleteMessageWithThreadConfirm(replyCount);
	}

	// The aggregate of the server (DTO-01), not `messageCount`: the latter holds the system root and
	// is not decreased by deletions, so a thread whose only reply is gone would still be called
	// non-empty and the confirm would name a reply that no longer exists.
	#getThreadReplyCount(): number
	{
		if (!ThreadManager.areThreadsAvailable(this.context.dialogId))
		{
			return 0;
		}

		const { replyCount } = this.store.getters['messages/comments/getByMessageId'](this.context.id);

		return replyCount;
	}

	#getDownloadSingleFileItem(file: ImModelFile): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_DOWNLOAD_FILE'),
			icon: OutlineIcons.DOWNLOAD,
			dataset: { testid: 'im-message-menu-download-file' },
			onClick: async function() {
				Analytics.getInstance().messageContextMenu.onFileDownload({
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});

				await MenuFileActions.download(file);
			}.bind(this),
		};
	}

	#getDownloadSeveralFilesItem(files: ImModelFile[]): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_DOWNLOAD_FILES'),
			icon: OutlineIcons.DOWNLOAD,
			dataset: { testid: 'im-message-menu-download-files' },
			onClick: async () => {
				Analytics.getInstance().messageContextMenu.onFileDownload({
					messageId: this.context.id,
					dialogId: this.context.dialogId,
				});
				Utils.file.downloadFiles(files);

				const needToShowPopup = PromoManager.getInstance().needToShow(PromoId.downloadSeveralFiles);
				if (needToShowPopup && Utils.browser.isChrome() && !Utils.platform.isBitrixDesktop())
				{
					await showDownloadAllFilesConfirm();
					void PromoManager.getInstance().markAsWatched(PromoId.downloadSeveralFiles);
				}
			},
		};
	}

	// With the feature off there is nothing to choose between: one item over the shared mark.
	#getSingleKindPinItem(): ?MenuItemOptions
	{
		if (!this.#canPinForAll())
		{
			return null;
		}

		const isPinned = this.#isPinnedForAll();

		return {
			title: isPinned ? Loc.getMessage('IM_DIALOG_CHAT_MENU_UNPIN') : Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN'),
			icon: OutlineIcons.PIN,
			dataset: { testid: 'im-message-menu-pin' },
			onClick: () => (isPinned ? this.#unpinForAll() : this.#pinForAll()),
		};
	}

	/**
	 * The notification waits for the answer, so it never stands over a mark that did not go through.
	 * Analytics counts the press instead of the answer and so stays ahead of the waiting.
	 */
	async #pinForAll(): Promise<void>
	{
		const reachedLimit = this.#getReachedPinLimit();
		if (reachedLimit !== null)
		{
			Notifier.chat.onMessagesPinLimitError(reachedLimit);
			Analytics.getInstance().messageContextMenu.onReachingPinsLimit(
				this.context.dialogId,
				MessagePinType.common,
			);

			return;
		}

		const messageService = new MessageService({ chatId: this.context.chatId });
		Analytics.getInstance().messageContextMenu.onPin(this.context.dialogId, MessagePinType.common);

		const isPinned = await messageService.pinMessage(this.context.chatId, this.context.id);
		if (isPinned)
		{
			Notifier.chat.onMessagePinned(false);
		}
	}

	async #unpinForAll(): Promise<void>
	{
		const messageService = new MessageService({ chatId: this.context.chatId });
		Analytics.getInstance().messageContextMenu.onUnpin(this.context.dialogId, MessagePinType.common);

		const isUnpinned = await messageService.unpinMessage(this.context.chatId, this.context.id);
		if (!isUnpinned)
		{
			return;
		}

		// the way back is offered here too: the menu is as far from the list as it gets
		Notifier.chat.onMessageUnpinned(false, () => {
			void messageService.pinMessage(this.context.chatId, this.context.id);
		});
	}

	async #pinForMe(): Promise<void>
	{
		const reachedLimit = this.#getReachedPersonalPinLimit();
		if (reachedLimit !== null)
		{
			Notifier.chat.onPersonalPinsLimitError(reachedLimit);
			Analytics.getInstance().messageContextMenu.onReachingPinsLimit(
				this.context.dialogId,
				MessagePinType.personal,
			);

			return;
		}

		const messageService = new MessageService({ chatId: this.context.chatId });
		Analytics.getInstance().messageContextMenu.onPin(this.context.dialogId, MessagePinType.personal);

		const isPinned = await messageService.pinMessagePersonally(this.context.chatId, this.context.id);
		if (isPinned)
		{
			Notifier.chat.onMessagePinned(true);
		}
	}

	async #unpinForMe(): Promise<void>
	{
		const messageService = new MessageService({ chatId: this.context.chatId });
		Analytics.getInstance().messageContextMenu.onUnpin(this.context.dialogId, MessagePinType.personal);

		const isUnpinned = await messageService.unpinMessagePersonally(this.context.chatId, this.context.id);
		if (!isUnpinned)
		{
			return;
		}

		Notifier.chat.onMessageUnpinned(true, () => {
			void messageService.pinMessagePersonally(this.context.chatId, this.context.id);
		});
	}

	#canPinForAll(): boolean
	{
		return PermissionManager.getInstance().canPerformActionByRole(
			ActionByRole.pinMessage,
			this.context.dialogId,
		);
	}

	#isPinnedForAll(): boolean
	{
		return this.store.getters['messages/pin/isPinned']({
			chatId: this.context.chatId,
			messageId: this.context.id,
		});
	}

	#isPinnedForMe(): boolean
	{
		return this.store.getters['messages/pin/isPersonalPinned']({
			chatId: this.context.chatId,
			messageId: this.context.id,
		});
	}

	// Each kind is counted against its own ceiling; the reached one is named in the notification.
	#getReachedPinLimit(): ?number
	{
		const limit = getPinLimits()?.maxPinsPerChat;
		const pins = this.store.getters['messages/pin/getPinned'](this.context.chatId);

		return isPinLimitReached(pins.length, limit) ? limit : null;
	}

	#getReachedPersonalPinLimit(): ?number
	{
		const limit = getPinLimits()?.maxPersonalPinsPerChat;
		const personalPins = this.store.getters['messages/pin/getPersonalPinned'](this.context.chatId);

		return isPinLimitReached(personalPins.length, limit) ? limit : null;
	}

	#isCurrentUserGuest(): boolean
	{
		return this.store.getters['users/isGuest'](this.getCurrentUserId());
	}
}
