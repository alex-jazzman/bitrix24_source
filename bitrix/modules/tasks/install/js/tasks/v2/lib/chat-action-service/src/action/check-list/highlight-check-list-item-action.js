import { EventEmitter } from 'main.core.events';

import { EventName, ChatAction } from 'tasks.v2.const';

import { CheckListBaseAction } from './check-list-base-action';
import type { ActionPayload } from '../../type/action-payload';

/**
 * Shows the item where the card is showing its check lists right now: in the card itself, or in the sheet of
 * check lists when it already stands open. Unlike ShowCheckListItems it never opens that sheet, and the message
 * about files added to an item keeps ShowCheckListItems, so the two are separate actions.
 */
class HighlightCheckListItemAction extends CheckListBaseAction
{
	getName(): string
	{
		return ChatAction.HighlightCheckListItem;
	}

	async execute(payload: ActionPayload): Promise<void>
	{
		if (!this.isValid(payload))
		{
			throw new Error('Invalid payload');
		}

		const { entityId, childrenIds, bindElement, coordinates } = payload;

		if (!this.isCheckListExists(payload, entityId))
		{
			this.showCheckListRemovedHint(bindElement, coordinates);
			this.releaseTransientData(payload);

			return;
		}

		const filteredItems = this.filterItemsBelongingToCheckList(payload, entityId, childrenIds);

		if (filteredItems.length === 0)
		{
			this.showCheckListItemsRemovedHint(bindElement, coordinates);
			this.releaseTransientData(payload);

			return;
		}

		try
		{
			EventEmitter.emit(EventName.RevealCheckListItems, { checkListItemIds: filteredItems.slice(0, 10) });
		}
		finally
		{
			this.releaseTransientData(payload);
		}
	}

	isTooltipOnly(payload: ActionPayload): boolean
	{
		const { entityId, childrenIds } = payload;

		if (!this.isCheckListExists(payload, entityId))
		{
			return true;
		}

		return this.filterItemsBelongingToCheckList(payload, entityId, childrenIds).length === 0;
	}
}

export const highlightCheckListItemAction = new HighlightCheckListItemAction();
