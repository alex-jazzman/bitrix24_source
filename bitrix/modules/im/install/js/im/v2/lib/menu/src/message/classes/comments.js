import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions, type MenuSectionOptions } from 'ui.system.menu';

import { EventType } from 'im.v2.const';
import { ChannelManager } from 'im.v2.lib.channel';
import { Feature, FeatureManager } from 'im.v2.lib.feature';

import { MessageMenu, MenuItemPlacement, MenuSectionCode, NestedMenuSectionCode } from './message-base';

export class CommentsMessageMenu extends MessageMenu
{
	getMenuItems(): MenuItemOptions[]
	{
		const message = this.context;
		const contextDialogId = this.context.dialogId;
		if (ChannelManager.isCommentsPostMessage(message, contextDialogId))
		{
			return this.#getCommentsPostMenuItems();
		}

		return this.getDefaultMenuItems();
	}

	getNestedItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getCopyFileItem(),
			this.getFavoriteItem(),
			this.getSaveToDiskItem(),
			this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null,
			this.getCreateMeetingItem(),
		];

		return this.groupItems(firstGroupItems, NestedMenuSectionCode.first);
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: MenuSectionCode.first },
			{ code: MenuSectionCode.second },
			{ code: MenuSectionCode.third },
		];
	}

	getNestedMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: NestedMenuSectionCode.first },
		];
	}

	getOpenInChannelItem(): ?MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_MENU_COMMENTS_OPEN_IN_CHANNEL'),
			icon: OutlineIcons.GO_TO_MESSAGE,
			onClick: () => {
				this.emitter.emit(EventType.dialog.closeComments);
			},
		};
	}

	#getCommentsPostMenuItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getCopyItem(),
			this.getCopyFileItem(),
		];
		const secondGroupItems = [
			this.getDownloadFileItem(),
			this.getSaveToDiskItem(),
		];

		return [
			...this.groupItems(firstGroupItems, MenuSectionCode.first),
			...this.groupItems(secondGroupItems, MenuSectionCode.second),
			...this.groupItems([this.getOpenInChannelItem()], MenuSectionCode.third),
		];
	}

	/**
	 * The client rule repeats the server one: the ban on forwarding out of a discussion is lifted by
	 * the threads feature alone, so an offered action is one the server will accept. Overrides the base
	 * item instead of wrapping it, so the rule holds for callers in the base class as well.
	 */
	getForwardItem(): ?MenuItemOptions
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isChatThreadsAvailable))
		{
			return null;
		}

		return super.getForwardItem();
	}

	// The seam for the menu of a thread: it keeps the dispatch above (a post of a discussion has the same
	// menu everywhere) and replaces the items of a comment with the items of a reply.
	getDefaultMenuItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getReplyItem(),
			this.getCopyItem(),
			this.getEditItem(),
			this.getDownloadFileItem(),
			this.getForwardItem(),
			this.getAskCopilotItem(),
			this.getCreateAiTaskItem(),
			this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(),
			...this.getAdditionalItems(),
		];

		return [
			...this.groupItems(firstGroupItems, MenuSectionCode.first),
			...this.groupItems([this.getDeleteItem()], MenuSectionCode.second),
		];
	}
}
