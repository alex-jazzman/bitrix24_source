import { Loc } from 'main.core';

import { checkListService } from 'tasks.v2.provider.service.check-list-service';
import { taskService } from 'tasks.v2.provider.service.task-service';

import { BaseAction } from '../base-action';
import { chatHint } from '../../chat-hint';
import { type ActionPayload, type CheckListTreeItem } from '../../type/action-payload';
import type { Coordinates } from '../../type/coordinates';

export class CheckListBaseAction extends BaseAction
{
	get needsTaskData(): boolean
	{
		return true;
	}

	get redirectsToTaskWhenNotReady(): boolean
	{
		return true;
	}

	isReady(payload: ActionPayload): boolean
	{
		return this.#hasLoadedTask(payload)
			&& (payload.isCardMounted === true || Array.isArray(payload.freshCheckListTree))
		;
	}

	// A chat link may outlive the store snapshot, so without a mounted card it validates its entity
	// against the server before it either opens the card or reports a removal.
	needsRefresh(payload: ActionPayload): boolean
	{
		return this.#hasLoadedTask(payload) && payload.isCardMounted !== true;
	}

	async refreshData(payload: ActionPayload): Promise<boolean>
	{
		try
		{
			// eslint-disable-next-line no-param-reassign
			payload.freshCheckListTree = await checkListService.getFreshTree(payload.taskId);

			return true;
		}
		catch
		{
			this.#showLoadFailedHint(payload.bindElement, payload.coordinates);
			this.releaseTransientData(payload);

			return false;
		}
	}

	showCheckListRemovedHint(bindElement: HTMLElement, coordinates: Object): void
	{
		void chatHint.show(
			Loc.getMessage('TASKS_V2_CHAT_ACTION_CHECK_LIST_REMOVED_HINT_MSGVER_1'),
			{ bindElement, coordinates },
		);
	}

	showCheckListItemsRemovedHint(bindElement: HTMLElement, coordinates: Object): void
	{
		void chatHint.show(
			Loc.getMessage('TASKS_V2_CHAT_ACTION_CHECK_LIST_ITEMS_REMOVED_HINT_MSGVER_1'),
			{ bindElement, coordinates },
		);
	}

	releaseTransientData(payload: ActionPayload): void
	{
		// eslint-disable-next-line no-param-reassign
		payload.freshCheckListTree = null;
	}

	isCheckListExists(payload: ActionPayload, checkListId: number): boolean
	{
		const freshTree = this.#getFreshTree(payload);

		return freshTree
			? freshTree.some(({ id }) => id === checkListId)
			: checkListService.isCheckListExists(checkListId)
		;
	}

	filterItemsBelongingToCheckList(
		payload: ActionPayload,
		checkListId: number,
		checkListItemIds: number[],
	): number[]
	{
		const freshTree = this.#getFreshTree(payload);
		if (!freshTree)
		{
			return checkListService.filterItemsBelongingToCheckList(checkListId, checkListItemIds);
		}

		const items = new Map(freshTree.map((item) => [item.id, item]));

		return checkListItemIds.filter((itemId) => this.#getRootId(items, itemId) === checkListId);
	}

	#getFreshTree(payload: ActionPayload): ?CheckListTreeItem[]
	{
		return payload.isCardMounted === true ? null : payload.freshCheckListTree;
	}

	#getRootId(items: Map<number, CheckListTreeItem>, itemId: number): number
	{
		const visited = new Set();
		let item = items.get(itemId);

		while (item?.parentId && !visited.has(item.id))
		{
			visited.add(item.id);
			item = items.get(item.parentId);
		}

		return item?.parentId === 0 ? item.id : 0;
	}

	#hasLoadedTask(payload: ActionPayload): boolean
	{
		return taskService.hasStoreTask(payload.taskId, false);
	}

	#showLoadFailedHint(bindElement: HTMLElement, coordinates: ?Coordinates): void
	{
		void chatHint.show(
			Loc.getMessage('TASKS_V2_CHAT_ACTION_CHECK_LIST_LOAD_FAILED'),
			{ bindElement, coordinates },
		);
	}
}
