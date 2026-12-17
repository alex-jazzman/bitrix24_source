import { mainPageFeature } from 'booking.feature.main-page';
import { type WaitListItemDto } from 'booking.infrastructure.service.wait-list-item';
import { waitListFeature } from 'booking.feature.wait-list';

import { BasePullHandler } from './base-pull-handler';

export class WaitListItemPullHandler extends BasePullHandler
{
	#delayTimeout: number | null = null;

	getMap(): { [command: string]: Function }
	{
		return {
			waitListItemAdded: this.#handleWaitListItemAdded,
			waitListItemDeleted: this.#handleWaitListItemDeleted,
		};
	}

	getDelayedMap(): { [command: string]: Function }
	{
		return {
			waitListItemAdded: this.#updateCounters,
			waitListItemDeleted: this.#updateCounters,
		};
	}

	#handleWaitListItemAdded = (params: { waitListItem: WaitListItemDto }): void => {
		waitListFeature.applyPulledWaitListItem(params.waitListItem);
	};

	#handleWaitListItemDeleted = (params: { id: number }): void => {
		waitListFeature.applyPulledWaitListItemDeletion(params.id);
	};

	#updateCounters = (): void => {
		if (this.#delayTimeout)
		{
			return;
		}

		this.#delayTimeout = setTimeout(async () => {
			try
			{
				await mainPageFeature.fetchCounters();
			}
			finally
			{
				this.#delayTimeout = null;
			}
		}, 0);
	};
}
