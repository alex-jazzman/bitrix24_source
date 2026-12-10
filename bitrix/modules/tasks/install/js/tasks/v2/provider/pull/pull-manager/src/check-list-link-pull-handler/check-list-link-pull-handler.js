import { Type } from 'main.core';

import { PullCommand } from 'tasks.v2.const';
import { checkListService } from 'tasks.v2.provider.service.check-list-service';

import { BasePullHandler } from '../handler/base-pull-handler';
import type { LinkUpdate } from './types';

/**
 * Tells the checklist service which items of a task hold a link that is no longer what the card shows.
 *
 * The event carries the fact alone, so there is nothing to apply and nothing worth a reload of the task: it goes
 * through the instant branch. Reading the new state of the links, and deciding whether it is worth reading at all,
 * belongs to the service that owns the set.
 */
export class CheckListLinkPullHandler extends BasePullHandler
{
	getMap(): { [command: string]: Function }
	{
		return {
			[PullCommand.CheckListLinkUpdated]: this.#handleLinkUpdated,
		};
	}

	#handleLinkUpdated = (data: LinkUpdate): void => {
		if (!data?.TASK_ID || !Type.isArrayFilled(data.ITEM_IDS))
		{
			return;
		}

		checkListService.markLinksDirty(data.TASK_ID, data.ITEM_IDS);
	};
}
