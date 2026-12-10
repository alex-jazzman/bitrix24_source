import { Core } from 'im.v2.application.core';
import { ChatType, PlacementType, SidebarMainPanelBlock, type SidebarMainPanelBlockType } from 'im.v2.const';
import { ChannelManager } from 'im.v2.lib.channel';
import { Feature, FeatureManager, TariffManager } from 'im.v2.lib.feature';
import { MarketManager } from 'im.v2.lib.market';

import { type ImModelChat } from 'im.v2.model';

export class BlockFilter
{
	#dialogId: string;
	#chat: ImModelChat;
	#blocks: SidebarMainPanelBlockType[];

	constructor(dialogId: string, blocks: SidebarMainPanelBlockType[])
	{
		this.#dialogId = dialogId;
		this.#chat = Core.getStore().getters['chats/get'](dialogId, true);
		this.#blocks = blocks;
	}

	run(): SidebarMainPanelBlockType[]
	{
		const blocksSet = new Set(this.#blocks);

		if (this.#isFileMigrationFinished())
		{
			blocksSet.delete(SidebarMainPanelBlock.fileUnsortedList);
		}
		else
		{
			blocksSet.delete(SidebarMainPanelBlock.fileList);
		}

		if (!this.#hasMarketApps())
		{
			blocksSet.delete(SidebarMainPanelBlock.marketAppList);
		}

		if (!this.#hasHistoryLimit())
		{
			blocksSet.delete(SidebarMainPanelBlock.tariffLimit);
		}

		if (this.#isGuest())
		{
			blocksSet.delete(SidebarMainPanelBlock.taskList);
			blocksSet.delete(SidebarMainPanelBlock.meetingList);
		}

		return [...blocksSet];
	}

	#isFileMigrationFinished(): boolean
	{
		return FeatureManager.isFeatureAvailable(Feature.sidebarFiles);
	}

	#hasMarketApps(): boolean
	{
		return MarketManager.getInstance().getAvailablePlacementsByType(PlacementType.sidebar, this.#dialogId).length > 0;
	}

	#hasHistoryLimit(): boolean
	{
		if (TariffManager.chatHistory.isAvailable())
		{
			return false;
		}

		const ruleOwner = this.#getChatOwningHistoryRule();
		if (!ruleOwner || ChannelManager.isChannel(ruleOwner.dialogId))
		{
			return false;
		}

		// the flags belong to the panels of this very chat: the rule of the owner decides whether the
		// server fills them, the rows they hide are the rows of the discussion itself
		return Core.getStore().getters['sidebar/hasHistoryLimit'](this.#chat.chatId);
	}

	// Server rule (Limit::isChatTypeAllowed()): a discussion keeps no history rule of its own and is
	// weighed by the rule of the chat it belongs to - one step up and no further. The comments of a
	// channel reach the channel this way and keep the exception it has.
	// A parent the store does not hold answers nothing, and the block stays away: a discussion is only
	// ever opened from its parent, so this is the state before the tree is loaded, not a chat without one.
	#getChatOwningHistoryRule(): ?ImModelChat
	{
		if (this.#chat.type !== ChatType.comment)
		{
			return this.#chat;
		}

		return Core.getStore().getters['chats/getParent'](this.#dialogId);
	}

	#isGuest(): boolean
	{
		return Core.getStore().getters['users/isGuest'](Core.getUserId());
	}
}
