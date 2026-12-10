import { EventEmitter } from 'main.core.events';

import { EventName, ChatAction } from 'tasks.v2.const';

import { CheckListBaseAction } from './check-list-base-action';
import type { ActionPayload } from '../../type/action-payload';

class ShowCheckListAction extends CheckListBaseAction
{
	getName(): string
	{
		return ChatAction.ShowCheckList;
	}

	async execute(payload: ActionPayload): Promise<void>
	{
		if (!this.isValid(payload))
		{
			throw new Error('Invalid payload');
		}

		const { entityId, bindElement, coordinates } = payload;

		if (!this.isCheckListExists(payload, entityId))
		{
			this.showCheckListRemovedHint(bindElement, coordinates);
			this.releaseTransientData(payload);

			return;
		}

		try
		{
			EventEmitter.emit(EventName.ShowCheckList, { checkListId: entityId });
		}
		finally
		{
			this.releaseTransientData(payload);
		}
	}

	isTooltipOnly(payload: ActionPayload): boolean
	{
		return !this.isCheckListExists(payload, payload.entityId);
	}
}

export const showCheckListAction = new ShowCheckListAction();
